/* ============================================================================
   adapters/mock.js — Mock flight supplier
   ----------------------------------------------------------------------------
   Deterministic generator (same input -> same output). Lifted from the
   flights-demo.html sandbox supplier. Used when no RapidAPI key is set,
   or as fallback when a real adapter fails. Always succeeds — never throws.
============================================================================ */

(function () {
  'use strict';

  const AIRPORTS = [
    // India
    { code: 'DEL', name: 'Indira Gandhi Intl',    city: 'Delhi',       country: 'India' },
    { code: 'BOM', name: 'Chhatrapati Shivaji',   city: 'Mumbai',      country: 'India' },
    { code: 'BLR', name: 'Kempegowda Intl',       city: 'Bengaluru',   country: 'India' },
    { code: 'MAA', name: 'Chennai Intl',          city: 'Chennai',     country: 'India' },
    { code: 'HYD', name: 'Rajiv Gandhi Intl',     city: 'Hyderabad',   country: 'India' },
    { code: 'CCU', name: 'Netaji Subhash',        city: 'Kolkata',     country: 'India' },
    { code: 'GOI', name: 'Goa Intl (Dabolim)',    city: 'Goa',         country: 'India' },
    { code: 'GOX', name: 'Manohar Intl (Mopa)',   city: 'Goa',         country: 'India' },
    { code: 'COK', name: 'Cochin Intl',           city: 'Kochi',       country: 'India' },
    { code: 'AMD', name: 'Sardar Vallabhbhai',    city: 'Ahmedabad',   country: 'India' },
    { code: 'CHD', name: 'Chandigarh Intl',       city: 'Chandigarh',  country: 'India' },
    { code: 'PNQ', name: 'Pune Intl',             city: 'Pune',        country: 'India' },
    { code: 'JAI', name: 'Jaipur Intl',           city: 'Jaipur',      country: 'India' },
    { code: 'LKO', name: 'Chaudhary Charan Singh',city: 'Lucknow',     country: 'India' },
    { code: 'IXC', name: 'Chandigarh (alt)',      city: 'Chandigarh',  country: 'India' },
    { code: 'IXB', name: 'Bagdogra',              city: 'Siliguri',    country: 'India' },
    { code: 'IXL', name: 'Kushok Bakula Rimpochee',city:'Leh',         country: 'India' },
    { code: 'SXR', name: 'Sheikh ul-Alam',        city: 'Srinagar',    country: 'India' },
    { code: 'TRV', name: 'Trivandrum Intl',       city: 'Thiruvananthapuram', country: 'India' },
    { code: 'BBI', name: 'Biju Patnaik',          city: 'Bhubaneswar', country: 'India' },
    { code: 'GAU', name: 'Lokpriya Gopinath',     city: 'Guwahati',    country: 'India' },
    { code: 'NAG', name: 'Dr. Babasaheb Ambedkar',city: 'Nagpur',      country: 'India' },
    { code: 'IDR', name: 'Devi Ahilya Bai',       city: 'Indore',      country: 'India' },
    { code: 'PAT', name: 'Jay Prakash Narayan',   city: 'Patna',       country: 'India' },
    { code: 'VNS', name: 'Lal Bahadur Shastri',   city: 'Varanasi',    country: 'India' },
    // Middle East
    { code: 'DXB', name: 'Dubai Intl',            city: 'Dubai',       country: 'UAE' },
    { code: 'AUH', name: 'Abu Dhabi Intl',        city: 'Abu Dhabi',   country: 'UAE' },
    { code: 'SHJ', name: 'Sharjah Intl',          city: 'Sharjah',     country: 'UAE' },
    { code: 'DOH', name: 'Hamad Intl',            city: 'Doha',        country: 'Qatar' },
    { code: 'RUH', name: 'King Khalid Intl',      city: 'Riyadh',      country: 'Saudi Arabia' },
    { code: 'JED', name: 'King Abdulaziz Intl',   city: 'Jeddah',      country: 'Saudi Arabia' },
    { code: 'MCT', name: 'Muscat Intl',           city: 'Muscat',      country: 'Oman' },
    { code: 'KWI', name: 'Kuwait Intl',           city: 'Kuwait City', country: 'Kuwait' },
    { code: 'BAH', name: 'Bahrain Intl',          city: 'Manama',      country: 'Bahrain' },
    // Asia Pacific
    { code: 'SIN', name: 'Changi',                city: 'Singapore',   country: 'Singapore' },
    { code: 'KUL', name: 'Kuala Lumpur Intl',     city: 'Kuala Lumpur',country: 'Malaysia' },
    { code: 'BKK', name: 'Suvarnabhumi',          city: 'Bangkok',     country: 'Thailand' },
    { code: 'DMK', name: 'Don Mueang',            city: 'Bangkok',     country: 'Thailand' },
    { code: 'HKT', name: 'Phuket Intl',           city: 'Phuket',      country: 'Thailand' },
    { code: 'DPS', name: 'Ngurah Rai',            city: 'Bali',        country: 'Indonesia' },
    { code: 'CGK', name: 'Soekarno-Hatta',        city: 'Jakarta',     country: 'Indonesia' },
    { code: 'HKG', name: 'Hong Kong Intl',        city: 'Hong Kong',   country: 'Hong Kong' },
    { code: 'NRT', name: 'Narita Intl',           city: 'Tokyo',       country: 'Japan' },
    { code: 'HND', name: 'Haneda',                city: 'Tokyo',       country: 'Japan' },
    { code: 'ICN', name: 'Incheon Intl',          city: 'Seoul',       country: 'South Korea' },
    { code: 'PVG', name: 'Pudong Intl',           city: 'Shanghai',    country: 'China' },
    { code: 'PEK', name: 'Beijing Capital',       city: 'Beijing',     country: 'China' },
    { code: 'SYD', name: 'Kingsford Smith',       city: 'Sydney',      country: 'Australia' },
    { code: 'MEL', name: 'Tullamarine',           city: 'Melbourne',   country: 'Australia' },
    { code: 'CMB', name: 'Bandaranaike Intl',     city: 'Colombo',     country: 'Sri Lanka' },
    { code: 'KTM', name: 'Tribhuvan Intl',        city: 'Kathmandu',   country: 'Nepal' },
    { code: 'MLE', name: 'Velana Intl',           city: 'Malé',        country: 'Maldives' },
    { code: 'PBH', name: 'Paro Intl',             city: 'Paro',        country: 'Bhutan' },
    // Europe
    { code: 'LHR', name: 'Heathrow',              city: 'London',      country: 'UK' },
    { code: 'LGW', name: 'Gatwick',               city: 'London',      country: 'UK' },
    { code: 'STN', name: 'Stansted',              city: 'London',      country: 'UK' },
    { code: 'CDG', name: 'Charles de Gaulle',     city: 'Paris',       country: 'France' },
    { code: 'ORY', name: 'Orly',                  city: 'Paris',       country: 'France' },
    { code: 'FRA', name: 'Frankfurt Intl',        city: 'Frankfurt',   country: 'Germany' },
    { code: 'MUC', name: 'Munich Intl',           city: 'Munich',      country: 'Germany' },
    { code: 'AMS', name: 'Schiphol',              city: 'Amsterdam',   country: 'Netherlands' },
    { code: 'ZRH', name: 'Zürich',                city: 'Zürich',      country: 'Switzerland' },
    { code: 'MAD', name: 'Barajas',               city: 'Madrid',      country: 'Spain' },
    { code: 'BCN', name: 'El Prat',               city: 'Barcelona',   country: 'Spain' },
    { code: 'FCO', name: 'Fiumicino',             city: 'Rome',        country: 'Italy' },
    { code: 'IST', name: 'Istanbul Airport',      city: 'Istanbul',    country: 'Turkey' },
    // Americas
    { code: 'JFK', name: 'John F Kennedy',        city: 'New York',    country: 'USA' },
    { code: 'EWR', name: 'Newark Liberty',        city: 'Newark',      country: 'USA' },
    { code: 'LAX', name: 'Los Angeles Intl',      city: 'Los Angeles', country: 'USA' },
    { code: 'SFO', name: 'San Francisco Intl',    city: 'San Francisco',country: 'USA' },
    { code: 'ORD', name: "O'Hare Intl",           city: 'Chicago',     country: 'USA' },
    { code: 'BOS', name: 'Logan Intl',            city: 'Boston',      country: 'USA' },
    { code: 'YYZ', name: 'Pearson Intl',          city: 'Toronto',     country: 'Canada' },
    { code: 'YVR', name: 'Vancouver Intl',        city: 'Vancouver',   country: 'Canada' },
    // Africa
    { code: 'CAI', name: 'Cairo Intl',            city: 'Cairo',       country: 'Egypt' },
    { code: 'JNB', name: 'O. R. Tambo',           city: 'Johannesburg',country: 'South Africa' },
    { code: 'NBO', name: 'Jomo Kenyatta',         city: 'Nairobi',     country: 'Kenya' }
  ];

  const CARRIERS = [
    { code: '6E', name: 'IndiGo',          color: '#0c2e8a' },
    { code: 'AI', name: 'Air India',       color: '#c01a1a' },
    { code: 'UK', name: 'Vistara',         color: '#522e72' },
    { code: 'SG', name: 'SpiceJet',        color: '#ce1126' },
    { code: 'QP', name: 'Akasa Air',       color: '#ff6d00' },
    { code: 'EK', name: 'Emirates',        color: '#d71920' },
    { code: 'SQ', name: 'Singapore',       color: '#0a2240' },
    { code: 'BA', name: 'British Airways', color: '#075aaa' },
  ];

  function rand(seed) { let x = Math.sin(seed) * 10000; return x - Math.floor(x); }

  window.Adapters = window.Adapters || {};

  window.Adapters.mock = {
    id: 'mock',
    name: 'Sandbox (Mock data)',
    requiresKey: false,
    description: 'Deterministic mock generator — always works, no key needed. Same input → same output.',

    searchAirports: async function (query) {
      query = (query || '').trim().toLowerCase();
      if (!query) return AIRPORTS.slice(0, 8);
      return AIRPORTS.filter(a =>
        a.code.toLowerCase().includes(query) ||
        a.city.toLowerCase().includes(query) ||
        a.name.toLowerCase().includes(query)
      ).slice(0, 8);
    },

    searchFlights: async function (criteria) {
      const o = criteria.origin;
      const d = criteria.destination;
      const dep = criteria.departDate;
      const pax = criteria.adults || 1;

      const seedStr = o + d + dep;
      let seed = [...seedStr].reduce((a, c) => a + c.charCodeAt(0), 0);
      const offers = [];

      // Two suppliers' worth of data (sandbox + premium)
      for (let supplier = 0; supplier < 2; supplier++) {
        const supName = supplier === 0 ? 'Sandbox' : 'Premium';
        const count = supplier === 0 ? 9 : 5;

        for (let i = 0; i < count; i++) {
          seed++;
          const car = CARRIERS[Math.floor(rand(seed) * CARRIERS.length)];
          const departBase = new Date(dep + 'T00:00:00');
          const startMin = Math.floor(rand(seed + 1) * 1380);
          const depMs = departBase.getTime() + startMin * 60000;
          const stops = rand(seed + 2) > 0.85 ? 2 : rand(seed + 3) > 0.55 ? 1 : 0;

          // Realistic-ish duration based on route
          const isMetroIndia = (['BOM', 'DEL', 'BLR', 'MAA', 'HYD', 'CCU'].includes(o) &&
                                ['BOM', 'DEL', 'BLR', 'MAA', 'HYD', 'CCU'].includes(d));
          const isIntl = (['DXB', 'AUH', 'SIN', 'BKK', 'LHR', 'JFK', 'CDG'].includes(d) ||
                          ['DXB', 'AUH', 'SIN', 'BKK', 'LHR', 'JFK', 'CDG'].includes(o));
          const baseDur = isMetroIndia ? 130 : isIntl ? 360 : 105;
          const dur = baseDur + stops * 65 + Math.floor(rand(seed + 4) * 40);

          const baseFare = isMetroIndia ? 3800 :
            (d === 'DXB' || o === 'DXB') ? 14500 :
            (d === 'SIN' || o === 'SIN') ? 22000 :
            (d === 'LHR' || o === 'LHR') ? 44000 :
            (d === 'JFK' || o === 'JFK') ? 65000 : 4200;
          const base = Math.floor(baseFare + rand(seed + 5) * 4000 + stops * -700);
          const total = Math.round(base * pax);

          offers.push({
            id: 'MK-' + seed.toString(36).toUpperCase(),
            supplier: 'mock-' + supName.toLowerCase(),
            supplierName: supName + ' Supplier',
            carrier: { code: car.code, name: car.name, color: car.color },
            flightNo: car.code + (100 + Math.floor(rand(seed + 6) * 900)),
            from: o, to: d,
            depart: new Date(depMs).toISOString(),
            arrive: new Date(depMs + dur * 60000).toISOString(),
            duration: dur,
            stops: stops,
            baseFare: Math.round(base * 0.78),
            taxes: Math.round(base * 0.22),
            total: total,
            currency: 'INR',
            cabinClass: criteria.cabinClass || 'ECONOMY',
            pax: pax
          });
        }
      }
      return offers;
    }
  };
})();
