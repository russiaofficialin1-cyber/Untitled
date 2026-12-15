'use strict';
/** Public country/state lookup used by the dependent registration address form. */
const express = require('express');
const geo = require('../lib/geo');

const router = express.Router();

router.get('/api/geo/states', (req, res) => {
  const country = geo.countryByCode(req.query.country);
  if (!country) {
    return res.status(404).json({ ok: false, error: 'Unknown country.' });
  }
  const states = geo.statesForCountryCode(country.code);
  return res.json({
    ok: true,
    country,
    states,
    manual: states.length === 0,
    postal: geo.postalRule(country.code),
  });
});

module.exports = router;
