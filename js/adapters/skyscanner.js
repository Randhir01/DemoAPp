/* ============================================================================
   adapters/skyscanner.js — RapidAPI Sky-Scanner3 adapter
   ----------------------------------------------------------------------------
   Targets the popular `sky-scanner3.p.rapidapi.com` host on the RapidAPI Hub.
   Subscribe at: https://rapidapi.com/apiheya/api/sky-scanner3
   Free tier available. Replace host in Settings if you prefer a different
   Sky-Scanner clone (sky-scanner3, sky-scanner44, skyscanner80, etc.) — the
   request shape is similar across them.

   Endpoints used:
     GET /flights/auto-complete?query={text}
     GET /flights/search-one-way?fromEntityId={id}&toEntityId={id}&departDate={YYYY-MM-DD}

   CORS: most RapidAPI providers return permissive CORS headers so this works
   from the browser. If your provider blocks browser calls you have two paths:
     1. Use a CORS proxy in development (https://corsproxy.io/?url=ENCODED_URL)
     2. Run the call from a tiny server-side proxy (recommended for prod)
============================================================================ */

(function () {
  'use strict';

  window.Adapters = window.Adapters || {};

  // --- carrier color palette (same as mock so UI looks consistent) ----------
  const CARRIER_COLORS = {
    '6E': '#0c2e8a', 'AI': '#c01a1a', 'UK': '#522e72', 'SG': '#ce1126',
    'QP': '#ff6d00', 'EK': '#d71920', 'SQ': '#0a2240', 'BA': '#075aaa',
    'LH': '#0a4d8a', 'AF': '#002157', 'QR': '#5c0f2c', 'TK': '#e30613',
    'EY': '#bba14f', 'KL': '#00a1de', 'CX': '#006564', 'AA': '#c8102e'
  };
  function colorFor(code) { return CARRIER_COLORS[code] || '#374151'; }

  async function rapidGet(path, params) {
    const host = window.FlightAPI.getApiHost();
    const key  = window.FlightAPI.getApiKey();
    if (!key) throw new Error('No RapidAPI key set. Open Settings to add one.');

    const qs = new URLSearchParams(params).toString();
    const url = `https://${host}${path}?${qs}`;

    const res = await fetch(url, {
      method: 'GET',
      headers: {
        'X-RapidAPI-Key': key,
        'X-RapidAPI-Host': host
      }
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error('RapidAPI ' + res.status + ': ' + text.slice(0, 200));
    }
    return await res.json();
  }

  /** Normalise an auto-complete result to our Airport shape. */
  function normalizeAirport(item) {
    // Sky-Scanner3 returns presentation + navigation blocks. We try a few shapes
    // so the adapter survives minor API changes.
    const code = item.presentation?.skyId
              || item.skyId
              || item.iata
              || item.id;
    const city = item.presentation?.title
              || item.presentation?.suggestionTitle
              || item.name
              || code;
    const country = item.presentation?.subtitle || item.country || '';
    const entityId = item.entityId
                  || item.navigation?.entityId
                  || item.id;
    return { code, name: city, city, country, entityId };
  }

  /** Normalise one flight itinerary to our FlightOffer shape. */
  function normalizeOffer(itin, pax) {
    const leg = (itin.legs && itin.legs[0]) || {};
    const seg0 = (leg.segments && leg.segments[0]) || {};
    const lastSeg = (leg.segments && leg.segments[leg.segments.length - 1]) || seg0;

    const code = seg0.marketingCarrier?.alternateId
              || seg0.operatingCarrier?.alternateId
              || (leg.carriers?.marketing?.[0]?.alternateId)
              || 'XX';
    const carrierName = seg0.marketingCarrier?.name
                     || leg.carriers?.marketing?.[0]?.name
                     || code;
    const flightNo = code + (seg0.flightNumber || (100 + Math.floor(Math.random() * 900)));
    const total = Number(itin.price?.raw || itin.price?.amount || 0);

    return {
      id: itin.id || ('SS-' + Math.random().toString(36).slice(2, 8).toUpperCase()),
      supplier: 'skyscanner-rapidapi',
      supplierName: 'Sky-Scanner (RapidAPI)',
      carrier: { code, name: carrierName, color: colorFor(code) },
      flightNo,
      from: leg.origin?.displayCode || leg.origin?.iataCode || '???',
      to:   leg.destination?.displayCode || leg.destination?.iataCode || '???',
      depart: leg.departure || seg0.departure,
      arrive: leg.arrival || lastSeg.arrival,
      duration: leg.durationInMinutes || 120,
      stops: typeof leg.stopCount === 'number' ? leg.stopCount : Math.max(0, (leg.segments?.length || 1) - 1),
      baseFare: Math.round(total * 0.78),
      taxes: Math.round(total * 0.22),
      total,
      currency: itin.price?.currency || 'USD',
      cabinClass: 'ECONOMY',
      pax: pax,
      raw: itin  // keep original payload so the UI can show "via RapidAPI"
    };
  }

  window.Adapters.skyscanner = {
    id: 'skyscanner',
    name: 'Sky-Scanner (RapidAPI)',
    requiresKey: true,
    description: 'Live data via sky-scanner3 on RapidAPI Hub. Needs your X-RapidAPI-Key (free tier available).',

    searchAirports: async function (query) {
      const data = await rapidGet('/flights/auto-complete', { query: query || '' });
      const list = data.data || data.items || [];
      return list.map(normalizeAirport).filter(a => a.code && a.entityId).slice(0, 10);
    },

    searchFlights: async function (criteria) {
      // Sky-Scanner3 requires entityIds (not IATA). Resolve them first if not given.
      let fromEntityId = criteria.fromEntityId;
      let toEntityId   = criteria.toEntityId;

      if (!fromEntityId) {
        const o = await this.searchAirports(criteria.origin);
        fromEntityId = o[0]?.entityId;
      }
      if (!toEntityId) {
        const d = await this.searchAirports(criteria.destination);
        toEntityId = d[0]?.entityId;
      }
      if (!fromEntityId || !toEntityId) {
        throw new Error('Could not resolve airport entity IDs for ' + criteria.origin + ' → ' + criteria.destination);
      }

      const data = await rapidGet('/flights/search-one-way', {
        fromEntityId,
        toEntityId,
        departDate: criteria.departDate,
        adults: String(criteria.adults || 1),
        currency: criteria.currency || 'INR',
        market:   criteria.market   || 'IN',
        locale:   criteria.locale   || 'en-IN'
      });

      // Sky-Scanner3 wraps results in data.itineraries OR data.flights, depending on version
      const itins = data.data?.itineraries
                 || data.itineraries
                 || data.data?.flights
                 || [];
      return itins.map(it => normalizeOffer(it, criteria.adults || 1));
    }
  };
})();
