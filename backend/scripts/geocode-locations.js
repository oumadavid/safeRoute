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
const { seedData } = require('../seeds/locations.seed');

const KNOWN_COORDS = Object.fromEntries(
  seedData.map((loc) => [loc.name, { lat: loc.lat, lng: loc.lng }])
);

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

// Nominatim improved coordinates live in seeds/locations.seed.js (KNOWN_COORDS).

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
    const dist = haversine(currentCoords, { lat, lng });
    const nameMatch = (r.name || '').trim().toLowerCase() === name.trim().toLowerCase();
    // Exact OSM name matches can be farther than 2km when the seed pin was wrong.
    if (nameMatch || dist < 2000) {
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
