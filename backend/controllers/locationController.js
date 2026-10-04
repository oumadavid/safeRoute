const Location = require('../models/Location');
const cache = require('../services/memoryCache');

const CATALOG_KEY = 'locations:active';
const CATALOG_TTL_MS = 5 * 60 * 1000;

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const haversineMeters = (a, b) => {
  const R = 6371000;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const x =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
};

const toClientLocation = (loc) => ({
  name: loc.name,
  lat: loc.location.coordinates[1],
  lng: loc.location.coordinates[0],
  type: loc.type,
  description: loc.description,
  visitCount: loc.visitCount,
  isVerified: loc.isVerified,
});

async function activeCatalog() {
  return cache.wrap(CATALOG_KEY, CATALOG_TTL_MS, () =>
    Location.find({ isActive: true })
      .select('name location type description visitCount isVerified')
      .limit(2000)
      .lean()
  );
}

function pointOf(loc) {
  const coords = loc.location?.coordinates;
  if (!Array.isArray(coords) || coords.length < 2) return null;
  return { lat: coords[1], lng: coords[0] };
}

// GET /api/locations/search?q=JKUAT&lat=-1.100&lng=37.015&limit=10
const searchLocations = async (req, res) => {
  try {
    const { q, lat, lng, limit = 10 } = req.query;
    const maxResults = Math.min(parseInt(limit) || 10, 20);
    const qNorm = typeof q === 'string' ? q.trim() : '';
    const hasQuery = qNorm.length >= 1;
    const originLat = parseFloat(lat);
    const originLng = parseFloat(lng);
    const origin =
      Number.isFinite(originLat) && Number.isFinite(originLng)
        ? { lat: originLat, lng: originLng }
        : null;

    const catalog = await activeCatalog();
    let locations;

    if (hasQuery) {
      const queryLower = qNorm.toLowerCase();
      locations = catalog.filter((loc) => (loc.name || '').toLowerCase().includes(queryLower));

      const tier = (loc) => {
        const name = (loc.name || '').toLowerCase();
        if (name === queryLower) return 0;
        if (name.startsWith(queryLower)) return 1;
        if (name.includes(queryLower)) return 2;
        return 3;
      };

      locations.sort((a, b) => {
        const byName = tier(a) - tier(b);
        if (byName !== 0) return byName;
        if (origin) {
          const pa = pointOf(a);
          const pb = pointOf(b);
          if (pa && pb) {
            const da = haversineMeters(origin, pa);
            const db = haversineMeters(origin, pb);
            if (da !== db) return da - db;
          }
        }
        return (b.visitCount || 0) - (a.visitCount || 0);
      });

      locations = locations.slice(0, maxResults);
    } else if (origin) {
      locations = catalog
        .map((loc) => ({ loc, point: pointOf(loc) }))
        .filter((row) => row.point && haversineMeters(origin, row.point) <= 5000)
        .sort((a, b) => haversineMeters(origin, a.point) - haversineMeters(origin, b.point))
        .slice(0, maxResults)
        .map((row) => row.loc);
    } else {
      locations = [...catalog]
        .sort((a, b) => (b.visitCount || 0) - (a.visitCount || 0))
        .slice(0, maxResults);
    }

    res.json({ success: true, locations: locations.filter((loc) => pointOf(loc)).map(toClientLocation) });
  } catch (error) {
    console.error('Search locations error:', error);
    res.status(500).json({ success: false, message: 'Error searching locations' });
  }
};

// POST /api/locations/log-visit
// body: { name, lat, lng, type }
const logVisit = async (req, res) => {
  try {
    const { name, lat, lng, type } = req.body;

    if (!lat || !lng || isNaN(parseFloat(lat)) || isNaN(parseFloat(lng))) {
      return res.status(400).json({ success: false, message: 'Valid coordinates required' });
    }

    const coords = [parseFloat(lng), parseFloat(lat)];
    const trimmedName = typeof name === 'string' ? name.trim().slice(0, 100) : '';

    let existing = null;
    if (trimmedName) {
      existing = await Location.findOne({
        isActive: true,
        name: { $regex: `^${escapeRegex(trimmedName)}$`, $options: 'i' },
      });
    }

    if (!existing) {
      existing = await Location.findOne({
        isActive: true,
        location: {
          $near: {
            $geometry: { type: 'Point', coordinates: coords },
            $maxDistance: 50,
          },
        },
      });
    }

    if (existing) {
      existing.visitCount += 1;
      existing.lastVisited = new Date();
      await existing.save();
    } else {
      await Location.create({
        name: trimmedName || 'Unknown Location',
        location: { type: 'Point', coordinates: coords },
        type: type || 'other',
        source: 'user_destination',
        visitCount: 1,
        lastVisited: new Date(),
        isVerified: false,
        isActive: true,
      });
    }

    cache.del(CATALOG_KEY);

    res.json({ success: true });
  } catch (error) {
    console.error('Log visit error:', error);
    res.status(500).json({ success: false, message: 'Error logging visit' });
  }
};

module.exports = { searchLocations, logVisit };
