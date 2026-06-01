/* ============================================================================
   api.js — Flight Search Port + Adapter Selector
   ----------------------------------------------------------------------------
   Two adapters are surfaced in the UI:
     · mock              — instant dummy data, no key, no setup
     · flightfaresearch  — live RapidAPI Flight Fare Search

   Other adapters (skyscanner, backend) exist on disk under js/adapters/ but
   are not loaded in the HTML pages. The pattern is the same — drop a script
   tag in to add them back.

   The demo RapidAPI key is pre-seeded on first load so "Live" works out of
   the box. Replace it in Settings before sharing with anyone.
============================================================================ */

(function () {
  'use strict';

  const LS_ADAPTER = 'tvl:adapter';
  const LS_KEY     = 'tvl:rapidapi_key';
  const LS_HOST    = 'tvl:rapidapi_host';

  const DEFAULTS = {
    adapter: 'mock',
    host:    'flight-fare-search.p.rapidapi.com',
    // Demo key from the user's curl. Rotate before any real use.
    demoKey: '2930be78c8mshdb359d0e664ab80p135a95jsn02ddc5a43df2'
  };

  // First-run seed: install the demo key + host if nothing's stored yet.
  if (localStorage.getItem(LS_KEY)  === null) localStorage.setItem(LS_KEY,  DEFAULTS.demoKey);
  if (localStorage.getItem(LS_HOST) === null) localStorage.setItem(LS_HOST, DEFAULTS.host);

  window.FlightAPI = {
    list: function () { return Object.values(window.Adapters || {}); },

    current: function () {
      const id = localStorage.getItem(LS_ADAPTER) || DEFAULTS.adapter;
      const a  = (window.Adapters || {})[id];
      return a || window.Adapters.mock;
    },

    setAdapter: function (id) { localStorage.setItem(LS_ADAPTER, id); },

    isLive: function () {
      const a = this.current();
      return a.requiresKey && !!this.getApiKey();
    },

    getApiKey:  function ()  { return localStorage.getItem(LS_KEY)  || ''; },
    setApiKey:  function (k) { localStorage.setItem(LS_KEY,  k || ''); },
    getApiHost: function ()  { return localStorage.getItem(LS_HOST) || DEFAULTS.host; },
    setApiHost: function (h) { localStorage.setItem(LS_HOST, h || ''); },

    searchAirports: async function (query) {
      const a = this.current();
      try { return await a.searchAirports(query); }
      catch (e) {
        console.warn('[FlightAPI] searchAirports failed in ' + a.id + ', falling back to mock:', e);
        return await window.Adapters.mock.searchAirports(query);
      }
    },

    searchFlights: async function (criteria) {
      const a  = this.current();
      const t0 = performance.now();
      try {
        const offers = await a.searchFlights(criteria);
        console.log('[FlightAPI] ' + a.name + ' returned ' + offers.length + ' offers in ' + Math.round(performance.now() - t0) + 'ms');
        return offers;
      } catch (e) {
        console.warn('[FlightAPI] ' + a.name + ' failed, falling back to mock:', e);
        window.FlightAPI.lastError = e.message || String(e);
        const fallback = await window.Adapters.mock.searchFlights(criteria);
        fallback.forEach(o => { o.fallback = true; });
        return fallback;
      }
    }
  };
})();
