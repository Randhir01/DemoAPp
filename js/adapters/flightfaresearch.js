/* ============================================================================
   adapters/flightfaresearch.js — RapidAPI "Flight Fare Search" adapter
   ----------------------------------------------------------------------------
   Host:        flight-fare-search.p.rapidapi.com
   Subscribe:   https://rapidapi.com/ntd119/api/flight-fare-search   (free tier OK)
   Endpoint:    GET /v2/flights/?from=LHR&to=DXB&date=YYYY-MM-DD&adult=1&type=economy&currency=USD

   The free RapidAPI responses for flight aggregators vary widely. This adapter
   handles both common shapes (airline/airport as object OR plain string) and
   falls back to a deep-discovery scan to find airport codes, prices, and times
   wherever they live in the JSON. The full raw response is exposed on
   window.FlightAPI.lastRawResponse for the "View raw" debug panel.
============================================================================ */

(function () {
  'use strict';

  window.Adapters = window.Adapters || {};

  const CARRIER_COLORS = {
    '6E': '#0c2e8a', 'AI': '#c01a1a', 'UK': '#522e72', 'SG': '#ce1126',
    'QP': '#ff6d00', 'EK': '#d71920', 'SQ': '#0a2240', 'BA': '#075aaa',
    'LH': '#0a4d8a', 'AF': '#002157', 'QR': '#5c0f2c', 'TK': '#e30613',
    'EY': '#bba14f', 'KL': '#00a1de', 'CX': '#006564', 'AA': '#c8102e',
    'UA': '#1b2e6e', 'DL': '#9e1b32', 'WY': '#7a1f3d', 'FZ': '#ff5a1f',
    'VS': '#e30613', 'IB': '#d70f3f', 'AY': '#0066b3'
  };
  function colorFor(code) { return CARRIER_COLORS[code] || '#374151'; }

  /* ------------------------------------------------------------------------
     Tiny helpers
  ------------------------------------------------------------------------ */
  function isObj(x)  { return x !== null && typeof x === 'object' && !Array.isArray(x); }
  function asStr(x)  { return (x === null || x === undefined) ? '' : String(x); }
  function isIATA3(s){ return typeof s === 'string' && /^[A-Z]{3}$/.test(s.trim()); }
  function isIATA2(s){ return typeof s === 'string' && /^[A-Z0-9]{2}$/.test(s.trim()); }

  /** Walk every leaf in the JSON, collect strings + numbers up to maxDepth. */
  function deepCollect(obj, depth = 0) {
    const out = { strings: [], numbers: [] };
    if (depth > 6 || obj == null) return out;
    if (typeof obj === 'string') out.strings.push(obj);
    else if (typeof obj === 'number') out.numbers.push(obj);
    else if (Array.isArray(obj)) {
      for (const v of obj) {
        const s = deepCollect(v, depth + 1);
        out.strings.push(...s.strings); out.numbers.push(...s.numbers);
      }
    } else if (isObj(obj)) {
      for (const v of Object.values(obj)) {
        const s = deepCollect(v, depth + 1);
        out.strings.push(...s.strings); out.numbers.push(...s.numbers);
      }
    }
    return out;
  }

  /** Follow a dotted path through an object. Returns undefined on miss. */
  function dot(o, path) {
    let cur = o;
    for (const seg of path.split('.')) {
      if (!isObj(cur)) return undefined;
      cur = cur[seg];
    }
    return cur;
  }

  /** Pick first non-empty string from multiple paths. */
  function pickStr(o, ...paths) {
    for (const p of paths) {
      const v = dot(o, p);
      if (typeof v === 'string' && v.trim()) return v.trim();
      if (typeof v === 'number') return String(v);
    }
    return null;
  }
  function pickNum(o, ...paths) {
    for (const p of paths) {
      const v = dot(o, p);
      if (typeof v === 'number' && isFinite(v)) return v;
      if (typeof v === 'string') {
        const n = Number(v.replace(/[^\d.]/g, ''));
        if (isFinite(n) && n > 0) return n;
      }
    }
    return null;
  }

  /** Find an AIRLINE CODE-like 2-char alpha string by scanning the item. */
  function discoverCarrierCode(item, fallbackName) {
    // 1. Common explicit fields
    const direct = pickStr(item,
      'airline.code', 'airline.iata', 'airlineCode', 'airline_code',
      'carrier.code', 'carrierCode', 'marketingAirlineCode',
      'marketingCarrier.code', 'marketingCarrierCode'
    );
    if (direct && isIATA2(direct.toUpperCase())) return direct.toUpperCase();

    // 2. If airline is a plain 2-char string (e.g. "EK")
    const al = item.airline;
    if (typeof al === 'string' && isIATA2(al.toUpperCase())) return al.toUpperCase();

    // 3. Pull from flightNumber if it's "EK002" / "EK 002"
    const fn = pickStr(item, 'flightNumber', 'flight.number', 'flightNo');
    if (fn) {
      const m = fn.match(/^([A-Z][A-Z0-9])\s*\d+/i);
      if (m) return m[1].toUpperCase();
    }

    // 4. Deep scan: first 2-letter uppercase token we can find
    const all = deepCollect(item).strings;
    for (const s of all) {
      const t = s.trim();
      if (isIATA2(t.toUpperCase()) && t.toUpperCase() !== 'OK') return t.toUpperCase();
    }

    // 5. Last resort
    return (fallbackName || 'XX').slice(0, 2).toUpperCase();
  }

  function discoverAirlineName(item, code) {
    // String shape: airline is just "Emirates"
    if (typeof item.airline === 'string' && item.airline.length > 2) return item.airline;
    const direct = pickStr(item,
      'airline.name', 'airlineName', 'airline_name',
      'carrier.name', 'carrierName',
      'marketingCarrier.name', 'marketingAirlineName'
    );
    if (direct) return direct;
    return code;
  }

  function discoverAirport(value, fallbackCode) {
    // value can be an object { code, name } or a plain "LHR" string
    if (typeof value === 'string') {
      const v = value.trim().toUpperCase();
      if (isIATA3(v)) return v;
      // Could be "LHR - Heathrow"
      const m = value.match(/\b([A-Z]{3})\b/);
      if (m) return m[1];
    } else if (isObj(value)) {
      const direct = pickStr(value, 'code', 'iata', 'iataCode', 'id', 'airportCode');
      if (direct && isIATA3(direct.toUpperCase())) return direct.toUpperCase();
    }
    return fallbackCode;
  }

  function discoverTime(value) {
    // ISO timestamp
    if (typeof value === 'string') {
      const s = value.trim();
      if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(s)) return s;
      // HH:MM only — leave as-is; UI will fmt.time use Date parse fallback
      if (/^\d{1,2}:\d{2}/.test(s)) return s;
    } else if (isObj(value)) {
      return pickStr(value, 'time', 'at', 'dateTime', 'datetime', 'iso');
    }
    return null;
  }

  function durationToMin(d) {
    if (typeof d === 'number') return Math.round(d);
    if (!d) return 0;
    const s = String(d).trim();
    let m = s.match(/(\d+)\s*h\s*(\d+)?/i);
    if (m) return Number(m[1]) * 60 + Number(m[2] || 0);
    m = s.match(/^(\d+):(\d+)/);
    if (m) return Number(m[1]) * 60 + Number(m[2]);
    m = s.match(/(\d+)\s*m/i);
    if (m) return Number(m[1]);
    const n = Number(s);
    return isFinite(n) ? n : 0;
  }

  /** Compute duration from two HH:MM (or ISO) timestamps. Handles midnight wrap. */
  function computeDurationMin(depart, arrive) {
    if (!depart || !arrive) return 0;
    function toMinutes(s) {
      // ISO timestamp → Date math
      const iso = String(s);
      if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(iso)) {
        const d = new Date(iso);
        if (!isNaN(d)) return d.getTime() / 60000;
      }
      // HH:MM
      const hm = String(s).match(/(\d{1,2}):(\d{2})/);
      if (hm) return Number(hm[1]) * 60 + Number(hm[2]);
      return null;
    }
    const a = toMinutes(depart);
    const b = toMinutes(arrive);
    if (a == null || b == null) return 0;
    let diff = b - a;
    // For HH:MM-only, < 0 means crossed midnight
    if (diff < 0 && diff > -1440) diff += 1440;
    // For ISO, diff is already in minutes (could be many hours)
    return Math.round(Math.abs(diff));
  }

  /** Find the price by trying named paths, currency-prefixed strings, then
      picking the largest plausible number in the item. Avoids the $30 trap. */
  function discoverPrice(item) {
    // 1. Named paths — try a wide list
    const named = pickNum(item,
      'totalPrice', 'priceUSD', 'priceINR', 'priceEUR', 'priceGBP',
      'price.total', 'price.amount', 'price.value', 'price.raw', 'price.formatted', 'price',
      'fare.total', 'fare.amount', 'fare.value', 'fare', 'totalFare',
      'totalAmount', 'totalCost', 'totalFareAmount', 'finalPrice',
      'adultPrice', 'amount', 'cost', 'lowestPrice', 'startingPrice'
    );

    // 2. Currency-prefixed strings anywhere in the item: "$525", "USD 525", "₹ 4500"
    const strings = deepCollect(item).strings;
    let stringHits = [];
    for (const s of strings) {
      const re = /(?:[\$€£₹¥]\s*|(?:USD|EUR|GBP|INR|JPY|AED|SGD|AUD|CAD)\s*)(\d{1,3}(?:,\d{3})*(?:\.\d{1,2})?|\d{2,6}(?:\.\d{1,2})?)/gi;
      let m;
      while ((m = re.exec(s)) !== null) {
        const n = Number(m[1].replace(/,/g, ''));
        if (isFinite(n) && n >= 30) stringHits.push(n);
      }
    }

    // 3. All raw numbers in a "could-be-a-fare" range
    const numHits = deepCollect(item).numbers.filter(n => n >= 30 && n <= 100000);

    const candidates = [];
    if (named && named >= 30) candidates.push(named);
    candidates.push(...stringHits, ...numHits);

    if (!candidates.length) return 0;

    // Rule: if the largest candidate is at least 2× the smallest plausible one,
    // the small one is almost certainly noise (baggage allowance / pax count /
    // "from $30" upsell). Prefer the largest in that case.
    const max = Math.max(...candidates);
    const min = Math.min(...candidates);
    if (max >= 50 && max >= 2 * min) return max;

    // Otherwise: trust the named path if we had one, else the largest.
    return named && named >= 30 ? named : max;
  }

  /* ------------------------------------------------------------------------
     The core normaliser
  ------------------------------------------------------------------------ */
  function normalizeOffer(item, criteria, idx) {
    // Segments live under a wide variety of keys
    const segments = item.segments || item.flights || item.legs
                   || item.outbound || item.itinerary || [];
    const seg0    = Array.isArray(segments) && segments.length ? segments[0]            : item;
    const segLast = Array.isArray(segments) && segments.length ? segments[segments.length - 1] : seg0;

    const carrierCode = discoverCarrierCode(seg0, asStr(seg0.airline) || asStr(item.airline));
    const carrierName = discoverAirlineName(seg0, carrierCode);

    const flightNoRaw = pickStr(seg0, 'flightNumber', 'flight.number', 'flightNo')
                     || pickStr(item, 'flightNumber', 'flightNo');
    const flightNo = flightNoRaw
      ? (/^[A-Z][A-Z0-9]/i.test(flightNoRaw) ? flightNoRaw.toUpperCase() : (carrierCode + flightNoRaw))
      : (carrierCode + (100 + Math.floor(Math.random() * 900)));

    const from = discoverAirport(seg0.departureAirport
                              || seg0.origin
                              || seg0.from
                              || pickStr(seg0, 'departure.iataCode', 'departure.code', 'fromCode'),
                              criteria.origin);
    const to   = discoverAirport(segLast.arrivalAirport
                              || segLast.destination
                              || segLast.to
                              || pickStr(segLast, 'arrival.iataCode', 'arrival.code', 'toCode'),
                              criteria.destination);

    const depart = discoverTime(seg0.departureTime
                             || seg0.departure
                             || pickStr(seg0, 'departureDateTime', 'departure.at')
                             || (isObj(seg0.departureAirport) ? seg0.departureAirport.time : null));
    const arrive = discoverTime(segLast.arrivalTime
                             || segLast.arrival
                             || pickStr(segLast, 'arrivalDateTime', 'arrival.at')
                             || (isObj(segLast.arrivalAirport) ? segLast.arrivalAirport.time : null));

    let duration = durationToMin(
      pickStr(item, 'totalDuration', 'duration', 'durationMinutes', 'totalDurationMinutes')
      || pickStr(seg0, 'duration', 'durationMinutes')
    );
    // Fall back to computing from depart/arrive when the field is missing.
    if (!duration) duration = computeDurationMin(depart, arrive);

    // Stops
    let stops = pickNum(item, 'stops', 'stopCount', 'numberOfStops');
    if (stops === null) {
      const stopType = pickStr(item, 'stopType', 'stops', 'type') || '';
      if (/direct|non.?stop/i.test(stopType)) stops = 0;
      else if (/(\d+)/.test(stopType)) stops = Number(RegExp.$1);
      else stops = Math.max(0, (Array.isArray(segments) ? segments.length - 1 : 0));
    }

    // Price — robust discovery: named paths → currency-prefixed strings → largest
    // plausible number, with a "drop noise" rule (largest dominates by 2× ⇒ pick it).
    const total = discoverPrice(item);

    const currency = pickStr(item, 'currency', 'price.currency', 'fare.currency') || criteria.currency;

    return {
      id:           pickStr(item, 'id', 'fareKey', 'ref') || ('FF-' + idx + '-' + Math.random().toString(36).slice(2, 6).toUpperCase()),
      supplier:     'flight-fare-search',
      supplierName: 'Flight Fare Search (RapidAPI)',
      carrier:      { code: carrierCode, name: carrierName, color: colorFor(carrierCode) },
      flightNo,
      from, to,
      depart, arrive,
      duration,
      stops,
      baseFare:     Math.round(total * 0.78 * 100) / 100,
      taxes:        Math.round(total * 0.22 * 100) / 100,
      total,
      currency,
      cabinClass:   (pickStr(item, 'fareType', 'cabin', 'class') || criteria.cabinClass || 'ECONOMY').toUpperCase(),
      pax:          criteria.adults || 1,
      bookingUrl:   pickStr(item, 'url', 'bookingUrl', 'deeplink'),
      raw:          item     // exposed so the Debug panel can show this
    };
  }

  /* ------------------------------------------------------------------------
     The HTTP call
  ------------------------------------------------------------------------ */
  async function rapidGet(path, params) {
    const host = 'flight-fare-search.p.rapidapi.com';
    const key  = window.FlightAPI.getApiKey();
    if (!key) throw new Error('No RapidAPI key set. Open Settings to add one.');

    const qs = new URLSearchParams(params).toString();
    const url = `https://${host}${path}?${qs}`;

    const res = await fetch(url, {
      method: 'GET',
      headers: { 'x-rapidapi-host': host, 'x-rapidapi-key': key }
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      const err = new Error('RapidAPI ' + res.status + ': ' + text.slice(0, 200));
      err.status = res.status;
      err.body   = text;
      if (res.status === 403) { err.code = 'NOT_SUBSCRIBED'; err.subscribeUrl = 'https://rapidapi.com/ntd119/api/flight-fare-search'; }
      else if (res.status === 401) err.code = 'BAD_KEY';
      else if (res.status === 429) err.code = 'RATE_LIMITED';
      throw err;
    }
    return await res.json();
  }

  /* ------------------------------------------------------------------------
     Find the array of itineraries no matter where it lives
  ------------------------------------------------------------------------ */
  function findItineraryArray(data) {
    if (Array.isArray(data)) return data;
    const named = ['results', 'data', 'flights', 'itineraries', 'offers', 'trips'];
    for (const n of named) {
      if (Array.isArray(data?.[n])) return data[n];
      if (Array.isArray(data?.[n]?.results)) return data[n].results;
      if (Array.isArray(data?.[n]?.itineraries)) return data[n].itineraries;
    }
    // Deep scan: largest array of objects in the payload
    let best = [];
    (function walk(o, d) {
      if (d > 5 || o == null) return;
      if (Array.isArray(o)) { if (o.length > best.length && isObj(o[0])) best = o; return; }
      if (isObj(o)) for (const v of Object.values(o)) walk(v, d + 1);
    })(data, 0);
    return best;
  }

  /* ------------------------------------------------------------------------
     Public adapter
  ------------------------------------------------------------------------ */
  window.Adapters.flightfaresearch = {
    id: 'flightfaresearch',
    name: 'Flight Fare Search (RapidAPI)',
    requiresKey: true,
    description: 'Live data via flight-fare-search.p.rapidapi.com on RapidAPI Hub.',

    // No airport autocomplete on this endpoint — defer to mock for the form.
    searchAirports: async function (query) { return await window.Adapters.mock.searchAirports(query); },

    searchFlights: async function (criteria) {
      const params = {
        from:     (criteria.origin      || '').toUpperCase(),
        to:       (criteria.destination || '').toUpperCase(),
        date:     criteria.departDate,
        adult:    String(criteria.adults || 1),
        type:     (criteria.cabinClass || 'economy').toLowerCase(),
        currency: criteria.currency || 'USD'
      };
      if (criteria.returnDate) params.return = criteria.returnDate;

      const data = await rapidGet('/v2/flights/', params);
      window.FlightAPI.lastRawResponse = data;            // for the Debug panel
      console.log('[flight-fare-search] raw response:', data);

      const list = findItineraryArray(data);
      console.log('[flight-fare-search] using ' + list.length + ' itineraries');
      if (list.length) console.log('[flight-fare-search] first item:', list[0]);

      return list.map((it, i) => normalizeOffer(it, criteria, i));
    }
  };
})();
