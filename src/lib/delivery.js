'use strict';
/**
 * Delivery calculator for KRYOFALCON.
 * Zone-based, fully admin-configurable. No paid maps API and no invented
 * distances: if a PIN code is unknown the result asks for a manual quote
 * rather than fabricating a distance or price.
 */
const db = require('../db');

async function resolvePincode(pincode) {
  const row = await db.one(
    `SELECT p.pincode, c.id AS city_id, c.name AS city_name, c.state, c.is_remote, z.id AS zone_id,
            z.name AS zone_name, z.distance_min_km, z.distance_max_km
     FROM delivery_pincodes p
     JOIN delivery_cities c ON c.id = p.city_id
     LEFT JOIN delivery_zones z ON z.id = c.zone_id
     WHERE p.pincode = ? AND p.is_active = 1 AND c.is_active = 1`,
    [String(pincode)]
  );
  return row || null;
}

async function getRate(zoneId, transportType = 'standard') {
  let rate = await db.one(
    `SELECT * FROM delivery_rates WHERE zone_id = ? AND transport_type = ? AND is_active = 1`,
    [zoneId, transportType]
  );
  if (!rate) {
    rate = await db.one(
      `SELECT * FROM delivery_rates WHERE zone_id = ? AND is_active = 1 ORDER BY transport_type = 'standard' DESC LIMIT 1`,
      [zoneId]
    );
  }
  return rate || null;
}

function num(v, d = 0) {
  const n = Number(v);
  return Number.isFinite(n) ? n : d;
}

/**
 * Calculate a delivery estimate.
 * @param {object} input { pincode, cartons, weightKg, transportType, urgent, loadingUnloading, remote }
 * @returns availability + estimate or manual-quote request
 */
async function calculate(input) {
  const pincode = String(input.pincode || '').trim();
  const cartons = Math.max(0, num(input.cartons, 0));
  const weightKg = Math.max(0, num(input.weightKg, 0));
  const transportType = input.transportType || 'standard';
  const urgent = !!input.urgent;
  const loadingUnloading = !!input.loadingUnloading;

  if (!/^\d{6}$/.test(pincode)) {
    return { ok: false, available: false, error: 'Please enter a valid 6-digit PIN code.' };
  }

  const pin = await resolvePincode(pincode);
  if (!pin || !pin.zone_id) {
    return {
      ok: true,
      available: false,
      manualQuote: true,
      message: 'We do not have an automated rate for this PIN code yet. Our team will confirm delivery feasibility and charges manually — please send a bulk transport quotation request.',
    };
  }

  const rate = await getRate(pin.zone_id, transportType);
  if (!rate) {
    return {
      ok: true,
      available: false,
      manualQuote: true,
      zone: pin.zone_name,
      city: pin.city_name,
      message: 'Delivery to this zone is possible; charges are confirmed manually by our team.',
    };
  }

  let charge = num(rate.base_charge);
  charge += cartons * num(rate.per_carton_charge);
  charge += weightKg * num(rate.per_kg_charge);
  if (rate.free_cartons_from && cartons >= rate.free_cartons_from && rate.per_carton_charge > 0) {
    charge = num(rate.base_charge) + weightKg * num(rate.per_kg_charge);
  }
  let luCharge = 0;
  if (loadingUnloading) luCharge = cartons * num(rate.loading_unloading_per_carton);
  let remoteSurcharge = pin.is_remote ? num(rate.remote_surcharge) : 0;
  let urgentSurcharge = 0;
  if (urgent) urgentSurcharge = (charge + remoteSurcharge) * (num(rate.urgent_surcharge_pct) / 100);

  let total = charge + luCharge + remoteSurcharge + urgentSurcharge;
  if (rate.min_charge > 0 && total < rate.min_charge && total > 0) total = num(rate.min_charge);

  const etaMin = num(rate.eta_days_min, 1);
  const etaMax = Math.max(etaMin, num(rate.eta_days_max, 3));

  return {
    ok: true,
    available: true,
    manualQuote: false,
    zone: pin.zone_name,
    city: pin.city_name,
    state: pin.state,
    distanceBandKm: `${pin.distance_min_km}–${pin.distance_max_km} km`,
    breakdown: {
      base: num(rate.base_charge),
      cartons,
      perCarton: num(rate.per_carton_charge),
      cartonCharge: cartons * num(rate.per_carton_charge),
      weightKg,
      perKg: num(rate.per_kg_charge),
      weightCharge: weightKg * num(rate.per_kg_charge),
      loadingUnloading: luCharge,
      remoteSurcharge,
      urgentSurcharge,
      minChargeApplied: rate.min_charge > 0 && total === num(rate.min_charge),
    },
    transportType: rate.transport_type,
    estimatedCharge: Number(total.toFixed(2)),
    etaDays: `${etaMin}–${etaMax}`,
    note: 'Indicative estimate. Final freight is confirmed on the quotation, subject to actual carton count, weight and transport arrangement.',
  };
}

module.exports = { calculate, resolvePincode, getRate };
