const Location = require('../models/Location');

// GET /api/locations/search?q=JKUAT&lat=-1.100&lng=37.015&limit=10
const searchLocations = async (req, res) => {
  try {
    const { q, lat, lng, limit = 10 } = req.query;
    const maxResults = Math.min(parseInt(limit) || 10, 20);
    const hasQuery = q && q.trim().length >= 1;
    const hasCoords = lat && lng && !isNaN(parseFloat(lat)) && !isNaN(parseFloat(lng));

    let locations;

    if (hasQuery) {
      // Text search, optionally proximity-biased
      const textResults = await Location.find(
        { isActive: true, $text: { $search: q.trim() } },
        { score: { $meta: 'textScore' } }
      )
        .sort({ score: { $meta: 'textScore' }, visitCount: -1 })
        .limit(maxResults)
        .lean();

      locations = textResults;
    } else if (hasCoords) {
      // No query string — return nearest locations
      locations = await Location.find({
        isActive: true,
        location: {
          $near: {
            $geometry: { type: 'Point', coordinates: [parseFloat(lng), parseFloat(lat)] },
            $maxDistance: 5000
          }
        }
      })
        .limit(maxResults)
        .lean();
    } else {
      // Fallback: most visited
      locations = await Location.find({ isActive: true })
        .sort({ visitCount: -1 })
        .limit(maxResults)
        .lean();
    }

    const result = locations.map(loc => ({
      name: loc.name,
      lat: loc.location.coordinates[1],
      lng: loc.location.coordinates[0],
      type: loc.type,
      description: loc.description,
      visitCount: loc.visitCount,
      isVerified: loc.isVerified
    }));

    res.json({ success: true, locations: result });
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

    // Upsert: increment visitCount if a location exists within 50m, otherwise create
    const existing = await Location.findOne({
      isActive: true,
      location: {
        $near: {
          $geometry: { type: 'Point', coordinates: coords },
          $maxDistance: 50
        }
      }
    });

    if (existing) {
      existing.visitCount += 1;
      existing.lastVisited = new Date();
      await existing.save();
    } else {
      await Location.create({
        name: (name || 'Unknown Location').trim().slice(0, 100),
        location: { type: 'Point', coordinates: coords },
        type: type || 'other',
        source: 'user_destination',
        visitCount: 1,
        lastVisited: new Date(),
        isVerified: false,
        isActive: true
      });
    }

    res.json({ success: true });
  } catch (error) {
    console.error('Log visit error:', error);
    res.status(500).json({ success: false, message: 'Error logging visit' });
  }
};

module.exports = { searchLocations, logVisit };
