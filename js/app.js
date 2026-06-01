/* ============================================================================
   app.js — Shared application logic + UI helpers
   ============================================================================ */
(function () {
  'use strict';

  /* ---------- Tiny DOM helpers ---------- */
  window.$  = (s, r = document) => r.querySelector(s);
  window.$$ = (s, r = document) => [...r.querySelectorAll(s)];

  /* ---------- Formatters ---------- */
  window.fmt = {
    money(n, ccy = 'INR') {
      if (!isFinite(n)) return '—';
      if (ccy === 'INR') return '₹ ' + Math.round(n).toLocaleString('en-IN');
      return new Intl.NumberFormat('en-IN', { style: 'currency', currency: ccy, maximumFractionDigits: 0 }).format(n);
    },
    time(iso) {
      if (!iso) return '—';
      return new Date(iso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false });
    },
    date(iso) {
      if (!iso) return '—';
      return new Date(iso).toDateString();
    },
    dur(min) {
      if (!min) return '—';
      const h = Math.floor(min / 60), m = Math.round(min % 60);
      return h + 'h ' + (m < 10 ? '0' + m : m) + 'm';
    }
  };

  /* ---------- ISO date helpers ---------- */
  window.dateUtils = {
    iso(d) { return new Date(d).toISOString().slice(0, 10); },
    addDays(n, base = new Date()) { const d = new Date(base); d.setDate(d.getDate() + n); return d; }
  };

  /* ---------- Storage ---------- */
  window.store = {
    get(k, def) { try { return JSON.parse(localStorage.getItem('tvl:' + k)) ?? def; } catch { return def; } },
    set(k, v)   { localStorage.setItem('tvl:' + k, JSON.stringify(v)); },
    del(k)      { localStorage.removeItem('tvl:' + k); }
  };

  /* ---------- Render the active-adapter pill in the header ---------- */
  window.renderAdapterPill = function () {
    const el = document.getElementById('adapter-pill');
    if (!el) return;
    const a = window.FlightAPI.current();
    const key = window.FlightAPI.getApiKey();
    const live = a.requiresKey && key;
    el.innerHTML = (live ? '🟢 ' : '🟡 ') + a.name;
    el.className = 'pill ' + (live ? 'good' : 'warn');
    el.title = live ? 'Live data via your RapidAPI key' : 'Mock data (no key) — click to configure';
    el.style.cursor = 'pointer';
    el.onclick = () => location.href = 'settings.html';
  };

  /* ---------- Search criteria ↔ querystring (so results page is shareable) */
  window.criteriaFromUrl = function () {
    const p = new URLSearchParams(location.search);
    return {
      origin:      p.get('from')   || 'LHR',
      destination: p.get('to')     || 'DXB',
      departDate:  p.get('depart') || window.dateUtils.iso(window.dateUtils.addDays(7)),
      returnDate:  p.get('return') || '',
      adults:      Number(p.get('adults') || 1),
      cabinClass:  p.get('cabin')  || 'economy',
      currency:    p.get('ccy')    || 'USD',
      market:      'IN',
      locale:      'en-IN'
    };
  };

  window.criteriaToUrl = function (c, page = 'flights.html') {
    const qs = new URLSearchParams({
      from: c.origin, to: c.destination, depart: c.departDate,
      adults: c.adults || 1,
      cabin: (c.cabinClass || 'economy').toLowerCase(),
      ccy: c.currency || 'USD'
    });
    if (c.returnDate) qs.set('return', c.returnDate);
    return page + '?' + qs.toString();
  };

  /* ---------- Bookings persistence ---------- */
  window.bookings = {
    list() { return window.store.get('bookings', []); },
    add(b) {
      const all = this.list();
      all.unshift(b);
      window.store.set('bookings', all);
    }
  };

  /* ---------- Airport lookup typeahead ----------
     Wraps an <input> with a dropdown that calls FlightAPI.searchAirports
     as the user types (debounced). Click / Enter selects → input is filled
     with the IATA code.
  ---------------------------------------------------------------------- */
  window.setupAirportLookup = function (inputEl) {
    if (!inputEl || inputEl.dataset.lookupWired === '1') return;
    inputEl.dataset.lookupWired = '1';

    // Wrap the input so the dropdown can position absolutely
    const wrap = document.createElement('div');
    wrap.className = 'lookup-wrap';
    inputEl.parentNode.insertBefore(wrap, inputEl);
    wrap.appendChild(inputEl);

    const list = document.createElement('div');
    list.className = 'lookup-list';
    wrap.appendChild(list);

    let activeIdx = -1;
    let timer = null;
    let lastResults = [];

    function close() { list.classList.remove('open'); list.innerHTML = ''; activeIdx = -1; }
    function open()  { list.classList.add('open'); }

    function render(results) {
      lastResults = results;
      if (!results.length) {
        list.innerHTML = '<div class="lookup-empty">No matches. Try a city or 3-letter IATA code.</div>';
        open();
        return;
      }
      list.innerHTML = results.map((a, i) => `
        <div class="lookup-item${i === activeIdx ? ' active' : ''}" data-i="${i}">
          <span class="code">${a.code || ''}</span>
          <div>
            <div class="city">${a.city || a.name || a.code}</div>
            <div class="meta">${a.name && a.name !== a.city ? a.name : ''}</div>
          </div>
          <span class="country">${a.country || ''}</span>
        </div>`).join('');
      open();

      list.querySelectorAll('.lookup-item').forEach(el => {
        el.addEventListener('mousedown', (ev) => { ev.preventDefault(); select(Number(el.dataset.i)); });
        el.addEventListener('mouseenter', () => { activeIdx = Number(el.dataset.i); paintActive(); });
      });
    }

    function paintActive() {
      list.querySelectorAll('.lookup-item').forEach((el, i) => el.classList.toggle('active', i === activeIdx));
      const el = list.querySelector('.lookup-item.active');
      if (el) el.scrollIntoView({ block: 'nearest' });
    }

    function select(i) {
      const r = lastResults[i];
      if (!r) return;
      inputEl.value = (r.code || '').toUpperCase();
      inputEl.dispatchEvent(new Event('change'));
      close();
    }

    async function query(q) {
      try {
        const res = await window.FlightAPI.searchAirports(q);
        // If the user typed something else while we awaited, drop the result
        if (inputEl.value.trim().toLowerCase() !== q.trim().toLowerCase()) return;
        render(res);
      } catch (e) {
        list.innerHTML = '<div class="lookup-empty">Lookup failed: ' + (e.message || e) + '</div>';
        open();
      }
    }

    inputEl.addEventListener('input', () => {
      clearTimeout(timer);
      const q = inputEl.value.trim();
      timer = setTimeout(() => query(q), 180);
    });
    inputEl.addEventListener('focus', () => { query(inputEl.value.trim()); });
    inputEl.addEventListener('blur',  () => { setTimeout(close, 150); });
    inputEl.addEventListener('keydown', (e) => {
      if (!list.classList.contains('open')) return;
      if (e.key === 'ArrowDown') { e.preventDefault(); activeIdx = Math.min(activeIdx + 1, lastResults.length - 1); paintActive(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); activeIdx = Math.max(activeIdx - 1, 0); paintActive(); }
      else if (e.key === 'Enter') { if (activeIdx >= 0) { e.preventDefault(); select(activeIdx); } }
      else if (e.key === 'Escape') close();
    });
  };

  /* ---------- Boot ---------- */
  document.addEventListener('DOMContentLoaded', () => {
    window.renderAdapterPill();
  });
})();
