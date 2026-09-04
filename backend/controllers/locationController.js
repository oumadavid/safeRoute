const Location = require('../models/Location');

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

const uniqueDocs = (docs) => {
  const seen = new Set();
  return docs.filter((doc) => {
    const id = String(doc._id);
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  });
};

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

    let locations;

    if (hasQuery) {
      const escaped = escapeRegex(qNorm);
      const [exact, startsWith, contains] = await Promise.all([
        Location.find({ isActive: true, name: { $regex: `^${escaped}$`, $options: 'i' } }).lean(),
        Location.find({ isActive: true, name: { $regex: `^${escaped}`, $options: 'i' } })
          .limit(maxResults)
          .lean(),
        Location.find({ isActive: true, name: { $regex: escaped, $options: 'i' } })
          .limit(maxResults)
          .lean(),
      ]);

      let textResults = [];
      try {
        textResults = await Location.find(
          { isActive: true, $text: { $search: qNorm } },
          { score: { $meta: 'textScore' } }
        )
          .sort({ score: { $meta: 'textScore' } })
          .limit(maxResults)
          .lean();
      } catch {
        textResults = [];
      }

      locations = uniqueDocs([...exact, ...startsWith, ...contains, ...textResults]);

      const queryLower = qNorm.toLowerCase();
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
          const da = haversineMeters(origin, {
            lat: a.location.coordinates[1],
            lng: a.location.coordinates[0],
          });
          const db = haversineMeters(origin, {
            lat: b.location.coordinates[1],
            lng: b.location.coordinates[0],
          });
          if (da !== db) return da - db;
        }
        return (b.visitCount || 0) - (a.visitCount || 0);
      });

      locations = locations.slice(0, maxResults);
    } else if (origin) {
      locations = await Location.find({
        isActive: true,
        location: {
          $near: {
            $geometry: { type: 'Point', coordinates: [origin.lng, origin.lat] },
            $maxDistance: 5000,
          },
        },
      })
        .limit(maxResults)
        .lean();
    } else {
      locations = await Location.find({ isActive: true })
        .sort({ visitCount: -1 })
        .limit(maxResults)
        .lean();
    }

    res.json({ success: true, locations: locations.map(toClientLocation) });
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

    res.json({ success: true });
  } catch (error) {
    console.error('Log visit error:', error);
    res.status(500).json({ success: false, message: 'Error logging visit' });
  }
};

module.exports = { searchLocations, logVisit };
