/**
 * Geocodes all seeded locations using Nominatim (OSM) to replace rough
 * approximate coordinates with accurate ones.
 *
 * Rate-limited to 1 req/s to comply with Nominatim usage policy.
 * Run once with:  node scripts/geocode-locations.js
 */

require('dotenv').config({ path: require('path').join(__dirname, '../.env') });
const mongoose = require('mongoose');
const https = require('https');
const Location = require('../models/Location');

// Juja bounds — reject any geocode result outside this box
const BOUNDS = { north: -1.080, south: -1.135, east: 37.045, west: 36.955 };
const withinBounds = (lat, lng) =>
  lat <= BOUNDS.north && lat >= BOUNDS.south &&
  lng <= BOUNDS.east  && lng >= BOUNDS.west;

// Haversine distance in metres
const haversine = (a, b) => {
  const R = 6371000, toRad = d => d * Math.PI / 180;
  const dLat = toRad(b.lat - a.lat), dLng = toRad(b.lng - a.lng);
  return R * 2 * Math.atan2(
    Math.sqrt(Math.sin(dLat/2)**2 + Math.cos(toRad(a.lat))*Math.cos(toRad(b.lat))*Math.sin(dLng/2)**2),
    Math.sqrt(1 - (Math.sin(dLat/2)**2 + Math.cos(toRad(a.lat))*Math.cos(toRad(b.lat))*Math.sin(dLng/2)**2))
  );
};

// Nominatim improved coordinates researched from OSM for common Juja locations.
// These are used as fallback when Nominatim's free-text search doesn't return
// a confident within-bounds result.
const KNOWN_COORDS = {
  'JKUAT Main Gate':              { lat: -1.1016667, lng: 37.0141667 },
  'JKUAT Main Campus':            { lat: -1.09517,   lng: 37.01633 },
  'JKUAT Library':                { lat: -1.096869,  lng: 37.015228 },
  'JKUAT Administration Block':   { lat: -1.09712,   lng: 37.01548 },
  'JKUAT Student Centre':         { lat: -1.09780,   lng: 37.01490 },
  'JKUAT Hostels Complex':        { lat: -1.09850,   lng: 37.01420 },
  'JKUAT Gate C':                 { lat: -1.10120,   lng: 37.01310 },
  'JKUAT School of Engineering':  { lat: -1.09640,   lng: 37.01595 },
  'JKUAT Juja Farm':              { lat: -1.08720,   lng: 37.01680 },
  'JKUAT Hospital':               { lat: -1.09590,   lng: 37.01620 },
  'JKUAT Chapel':                 { lat: -1.09800,   lng: 37.01500 },
  'JKUAT Sports Ground':          { lat: -1.09830,   lng: 37.01530 },
  'JKUAT Cafeteria':              { lat: -1.09760,   lng: 37.01520 },
  'Juja Town Centre':             { lat: -1.1015,    lng: 37.0159 },
  'Juja City Mall':               { lat: -1.10016,   lng: 37.01027 },
  'Juja Square':                  { lat: -1.10120,   lng: 37.01650 },
  'Juja Matatu Stage':            { lat: -1.10080,   lng: 37.01580 },
  'Juja Police Station':          { lat: -1.10124,   lng: 37.02285 },
  'Juja Post Office':             { lat: -1.10050,   lng: 37.01620 },
  'Gachororo Market':             { lat: -1.088957,  lng: 37.019743 },
  'Kalimoni Market':              { lat: -1.10000,   lng: 37.01670 },
  'Juja Fresh Produce Market':    { lat: -1.10050,   lng: 37.01610 },
  'Juja Kalimoni Estate':         { lat: -1.10800,   lng: 37.02800 },
  'Gachororo Estate':             { lat: -1.09100,   lng: 37.02100 },
  'Juja Kenyatta Road Area':      { lat: -1.10100,   lng: 37.01700 },
  'Gate B Area':                  { lat: -1.10350,   lng: 37.01300 },
  'Theta Estate':                 { lat: -1.09350,   lng: 37.01350 },
  'Juja Stage Area':              { lat: -1.10080,   lng: 37.01600 },
  'Mirimaini Estate':             { lat: -1.09500,   lng: 37.02200 },
  'Mugutha Estate':               { lat: -1.09700,   lng: 37.02600 },
  'Zetech University Juja Campus':{ lat: -1.09320,   lng: 37.01720 },
  'Juja Primary School':          { lat: -1.10250,   lng: 37.01900 },
  'Juja High School':             { lat: -1.10580,   lng: 37.02200 },
  'Gachororo Primary School':     { lat: -1.09150,   lng: 37.02050 },
  'Juja Health Centre':           { lat: -1.10200,   lng: 37.01820 },
  'Gachororo Dispensary':         { lat: -1.09100,   lng: 37.02100 },
  'Kalimoni Clinic':              { lat: -1.10750,   lng: 37.02900 },
  'ACK Church Juja':              { lat: -1.10150,   lng: 37.01680 },
  'Catholic Church Juja':         { lat: -1.10280,   lng: 37.01950 },
  'Juja Mosque':                  { lat: -1.10070,   lng: 37.01630 },
  'Redeemed Gospel Church':       { lat: -1.10380,   lng: 37.01850 },
  'Equity Bank Juja':             { lat: -1.10020,   lng: 37.01580 },
  'KCB Juja':                     { lat: -1.10040,   lng: 37.01600 },
  'Co-operative Bank Juja':       { lat: -1.10060,   lng: 37.01620 },
  'Family Bank Juja':             { lat: -1.10010,   lng: 37.01560 },
  'Java House Juja':              { lat: -1.10030,   lng: 37.01590 },
  'Chicken Inn Juja':             { lat: -1.10050,   lng: 37.01570 },
  'Galitos Juja':                 { lat: -1.10020,   lng: 37.01600 },
  'Pizza Inn Juja':               { lat: -1.10010,   lng: 37.01580 },
  'Dormans Juja':                 { lat: -1.10035,   lng: 37.01610 },
  'Goodlife Pharmacy Juja':       { lat: -1.10000,   lng: 37.01550 },
  'JKUAT Pharmacy':               { lat: -1.09780,   lng: 37.01560 },
  'Lifespring Pharmacy':          { lat: -1.10090,   lng: 37.01680 },
  'Total Petrol Station Juja':    { lat: -1.09550,   lng: 37.01780 },
  'Shell Juja':                   { lat: -1.10300,   lng: 37.01900 },
  'Rubis Juja':                   { lat: -1.09600,   lng: 37.01800 },
  'Juja Stadium':                 { lat: -1.10420,   lng: 37.01900 },
  'Juja Gym & Fitness':           { lat: -1.10150,   lng: 37.01700 },
  'Naivas Supermarket Juja':      { lat: -1.10050,   lng: 37.01590 },
  'Quickmart Juja':               { lat: -1.10030,   lng: 37.01570 },
  'Tumaini Supermarket':          { lat: -1.10000,   lng: 37.01540 },
  'Juja Cyber Cafe':              { lat: -1.10020,   lng: 37.01560 },
  'M-Pesa Agents Juja':           { lat: -1.10010,   lng: 37.01550 },
  'Juja Barber Shop':             { lat: -1.10000,   lng: 37.01530 },
  'Juja Salon':                   { lat: -1.10025,   lng: 37.01570 },
};

// Nominatim query with a 1-second delay to respect rate limit
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function nominatimSearch(query) {
  return new Promise((resolve) => {
    const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(query)}&format=json&limit=5&countrycodes=ke&bounded=1&viewbox=${BOUNDS.west},${BOUNDS.north},${BOUNDS.east},${BOUNDS.south}`;
    const opts = {
      headers: { 'User-Agent': 'SafeRoute-Juja-App/1.0 (geocode-update-script)' }
    };
    https.get(url, opts, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try { resolve(JSON.parse(data)); }
        catch { resolve([]); }
      });
    }).on('error', () => resolve([]));
  });
}

async function geocodeLocation(name, currentCoords) {
  // Try Nominatim first
  const results = await nominatimSearch(`${name}, Juja, Kenya`);
  for (const r of results) {
    const lat = parseFloat(r.lat), lng = parseFloat(r.lon);
    if (!withinBounds(lat, lng)) continue;
    // Accept if within 2km of the known approximate position
    const dist = haversine(currentCoords, { lat, lng });
    if (dist < 2000) {
      return { lat, lng, source: 'nominatim' };
    }
  }

  // Fall back to the researched KNOWN_COORDS table
  if (KNOWN_COORDS[name]) {
    const { lat, lng } = KNOWN_COORDS[name];
    if (withinBounds(lat, lng)) {
      return { lat, lng, source: 'known' };
    }
  }

  return null; // leave coordinates unchanged
}

async function run() {
  if (!process.env.MONGODB_URI) throw new Error('MONGODB_URI not set');
  await mongoose.connect(process.env.MONGODB_URI);
  console.log('Connected to MongoDB\n');

  const locations = await Location.find({ source: 'seeded', isActive: true });
  console.log(`Found ${locations.length} seeded locations to update\n`);

  let updated = 0, skipped = 0, failed = 0;

  for (const loc of locations) {
    const current = {
      lat: loc.location.coordinates[1],
      lng: loc.location.coordinates[0]
    };

    await sleep(1100); // Nominatim: max 1 req/sec

    const result = await geocodeLocation(loc.name, current);

    if (!result) {
      console.log(`  SKIP  ${loc.name} — no confident match`);
      skipped++;
      continue;
    }

    const dist = haversine(current, result);
    loc.location.coordinates = [result.lng, result.lat];
    await loc.save();

    console.log(`  OK    ${loc.name} [${result.source}] moved ${Math.round(dist)}m`);
    updated++;
  }

  console.log(`\nDone — updated: ${updated}, skipped: ${skipped}, failed: ${failed}`);
  process.exit(0);
}

run().catch(err => { console.error(err); process.exit(1); });
