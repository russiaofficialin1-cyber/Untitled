'use strict';
/**
 * Delivery seed data — Aligarh hub, ~150 km reference coverage.
 * PIN codes verified against India Post / district PIN directories (Nov 2026):
 *   Aligarh 202001, Hathras 204101, Sasni 204216, Khair 202138, Iglas 202124,
 *   Atrauli 202280, Agra 282001, Delhi 110001, Faridabad 121001, Palwal 121102,
 *   Ghaziabad 201001, Noida 201301, Greater Noida 201310, Bulandshahr 203001,
 *   Khurja 203131, Etah 207001, Kasganj 207123, Mathura 281001, Vrindavan 281121,
 *   Sikandrabad 203205, Hapur 245101, Jewar 203135.
 *
 * NOTE ON RATES: base/per-carton charges below are PLACEHOLDER admin-editable
 * values so the calculator works end-to-end. The owner must confirm actual
 * transporter rates before launch (Settings shows this reminder).
 */

const ZONES = [
  { slug: 'zone-a-local', name: 'Zone A — Aligarh & Nearby', dmin: 0, dmax: 30, order: 1,
    desc: 'Aligarh city and nearby towns within approximately 30 km road distance.' },
  { slug: 'zone-b-regional', name: 'Zone B — Regional', dmin: 30, dmax: 75, order: 2,
    desc: 'Towns within approximately 30–75 km road distance of Aligarh.' },
  { slug: 'zone-c-longhaul', name: 'Zone C — Long Haul', dmin: 75, dmax: 150, order: 3,
    desc: 'Cities within approximately 75–150 km road distance (initial target coverage).' },
  { slug: 'zone-d-ncr', name: 'Zone D — Delhi NCR', dmin: 150, dmax: 260, order: 4,
    desc: 'Delhi NCR belt — subject to transport availability and route feasibility.' },
];

// city: [name, state, zoneSlug, isRemote, pincodes...]
const CITIES = [
  ['Aligarh', 'Uttar Pradesh', 'zone-a-local', 0, ['202001', '202002']],
  ['Khair', 'Uttar Pradesh', 'zone-a-local', 0, ['202138']],
  ['Iglas', 'Uttar Pradesh', 'zone-a-local', 0, ['202124']],
  ['Atrauli', 'Uttar Pradesh', 'zone-a-local', 0, ['202280']],
  ['Hathras', 'Uttar Pradesh', 'zone-b-regional', 0, ['204101']],
  ['Sasni', 'Uttar Pradesh', 'zone-b-regional', 0, ['204216']],
  ['Bulandshahr', 'Uttar Pradesh', 'zone-b-regional', 0, ['203001']],
  ['Khurja', 'Uttar Pradesh', 'zone-b-regional', 0, ['203131']],
  ['Etah', 'Uttar Pradesh', 'zone-c-longhaul', 0, ['207001']],
  ['Kasganj', 'Uttar Pradesh', 'zone-c-longhaul', 0, ['207123']],
  ['Agra', 'Uttar Pradesh', 'zone-c-longhaul', 0, ['282001']],
  ['Mathura', 'Uttar Pradesh', 'zone-c-longhaul', 0, ['281001']],
  ['Vrindavan', 'Uttar Pradesh', 'zone-c-longhaul', 0, ['281121']],
  ['Sikandrabad', 'Uttar Pradesh', 'zone-c-longhaul', 0, ['203205']],
  ['Hapur', 'Uttar Pradesh', 'zone-c-longhaul', 1, ['245101']],
  ['Jewar', 'Uttar Pradesh', 'zone-d-ncr', 1, ['203135']],
  ['Noida', 'Uttar Pradesh', 'zone-d-ncr', 0, ['201301']],
  ['Greater Noida', 'Uttar Pradesh', 'zone-d-ncr', 0, ['201310']],
  ['Ghaziabad', 'Uttar Pradesh', 'zone-d-ncr', 0, ['201001']],
  ['Delhi', 'Delhi', 'zone-d-ncr', 0, ['110001']],
  ['Faridabad', 'Haryana', 'zone-d-ncr', 0, ['121001']],
  ['Palwal', 'Haryana', 'zone-d-ncr', 1, ['121102']],
];

// Placeholder transporter rates per zone (base, per carton, per kg, min, eta days, urgent %, LU per carton)
const RATES = [
  { zone: 'zone-a-local', transport: 'standard', base: 150, perCarton: 8, perKg: 0.5, min: 150, remote: 100, urgentPct: 25, lu: 2, etaMin: 1, etaMax: 1 },
  { zone: 'zone-a-local', transport: 'dedicated', base: 700, perCarton: 4, perKg: 0, min: 700, remote: 100, urgentPct: 20, lu: 2, etaMin: 1, etaMax: 1 },
  { zone: 'zone-b-regional', transport: 'standard', base: 350, perCarton: 12, perKg: 0.8, min: 350, remote: 200, urgentPct: 30, lu: 3, etaMin: 1, etaMax: 2 },
  { zone: 'zone-b-regional', transport: 'dedicated', base: 1400, perCarton: 6, perKg: 0, min: 1400, remote: 200, urgentPct: 20, lu: 3, etaMin: 1, etaMax: 1 },
  { zone: 'zone-c-longhaul', transport: 'standard', base: 700, perCarton: 18, perKg: 1.1, min: 700, remote: 350, urgentPct: 35, lu: 4, etaMin: 1, etaMax: 3 },
  { zone: 'zone-c-longhaul', transport: 'dedicated', base: 2800, perCarton: 9, perKg: 0, min: 2800, remote: 350, urgentPct: 20, lu: 4, etaMin: 1, etaMax: 2 },
  { zone: 'zone-d-ncr', transport: 'standard', base: 1100, perCarton: 22, perKg: 1.4, min: 1100, remote: 400, urgentPct: 40, lu: 5, etaMin: 1, etaMax: 3 },
  { zone: 'zone-d-ncr', transport: 'dedicated', base: 4200, perCarton: 11, perKg: 0, min: 4200, remote: 400, urgentPct: 20, lu: 5, etaMin: 1, etaMax: 2 },
];

module.exports = { ZONES, CITIES, RATES };
