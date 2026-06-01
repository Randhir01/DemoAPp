/* ============================================================================
   adapters/backend.js — Local ASP.NET Core 8 backend proxy
   ----------------------------------------------------------------------------
   Calls our own API which forwards to RapidAPI. Solves browser CORS and keeps
   the RapidAPI key on the server. Start the backend first:

     cd D:\products\traveling\sampleApp\Backend
     dotnet run

   The backend exposes:
     GET  /api/flights/search?from=LHR&to=DXB&depart=2026-06-08&adults=1&cabin=economy&currency=USD
     GET  /api/health

   The key lives in Backend/appsettings.json (RapidApi:Key) — never in the SPA.
============================================================================ */

(function () {
  'use strict';

  window.Adapters = window.Adapters || {};

  window.Adapters.backend = {
    id: 'backend',
    name: 'Local ASP.NET Core backend',
    requiresKey: false,
    description: 'Recommended. Calls http://localhost:5001 which proxies RapidAPI. No CORS, key stays on server.',

    searchAirports: async function (query) {
      return await window.Adapters.mock.searchAirports(query);
    },

    searchFlights: async function (criteria) {
      const base = window.FlightAPI.getBackendUrl();
      const qs = new URLSearchParams({
        from:     (criteria.origin      || '').toUpperCase(),
        to:       (criteria.destination || '').toUpperCase(),
        depart:   criteria.departDate,
        adults:   String(criteria.adults || 1),
        cabin:    (criteria.cabinClass || 'economy').toLowerCase(),
        currency: criteria.currency || 'USD'
      });
      if (criteria.returnDate) qs.set('return', criteria.returnDate);

      const url = base.replace(/\/$/, '') + '/api/flights/search?' + qs.toString();
      const res = await fetch(url);
      if (!res.ok) {
        const text = await res.text().catch(() => '');
        throw new Error('Backend ' + res.status + ': ' + text.slice(0, 200));
      }
      const data = await res.json();
      // Backend already returns offers in our normalised shape (see Program.cs).
      return data.offers || [];
    }
  };
})();
