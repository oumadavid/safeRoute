const Incident = require('../models/Incident');
const notificationService = require('../services/notificationService');
const cache = require('../services/memoryCache');
const incidentMedia = require('../services/incidentMedia');

const NEARBY_TTL_MS = 30_000;

const reportIncident = async (req, res) => {
  try {
    const { type, description, severity, location } = req.body;

    // Validation
    if (!req.user || !req.user._id) {
      return res.status(401).json({ message: 'Unauthorized user' });
    }
    if (!type || !description || !location) {
      return res.status(400).json({ 
        message: 'Missing required fields: type, description, location',
        received: { type: !!type, description: !!description, location: !!location }
      });
    }

    // Parse and validate location
    let parsedLocation;
    try {
      parsedLocation = typeof location === 'string' ? JSON.parse(location) : location;
    } catch (parseError) {
      return res.status(400).json({ 
        message: 'Invalid location format. Expected JSON string or object',
        error: parseError.message 
      });
    }

    if (!parsedLocation.lat || !parsedLocation.lng) {
      return res.status(400).json({ 
        message: 'Location must contain lat and lng properties',
        received: parsedLocation 
      });
    }

    const lat = parseFloat(parsedLocation.lat);
    const lng = parseFloat(parsedLocation.lng);
    if (isNaN(lat) || isNaN(lng)) {
      return res.status(400).json({ 
        message: 'Location coordinates must be valid numbers',
        received: { lat: parsedLocation.lat, lng: parsedLocation.lng }
      });
    }

    // Handle uploaded images
    const images = req.files ? req.files.map(file => file.path) : [];

    // Save the incident
    const incident = await Incident.create({
      userId: req.user._id,
      type,
      location: {
        type: 'Point',
        coordinates: [lng, lat]
      },
      description,
      severity: severity || 'medium',
      images
    });

    res.status(201).json({
      message: 'Incident reported successfully',
      incident: {
        id: incident._id,
        type: incident.type,
        description: incident.description,
        severity: incident.severity,
        location: incident.location,
        createdAt: incident.createdAt
      }
    });

    notificationService.notifyNearbyIncident({
      incident,
      reporterId: req.user._id,
    }).then((result) => {
      if (!req.io || !result?.userIds?.length) return;
      result.userIds.forEach((id) => {
        req.io.to(`user-${id}`).emit('new-incident', { incident });
      });
    }).catch((error) => console.error('Nearby incident notify error:', error));
  } catch (error) {
    console.error('Report incident error:', error);
    res.status(500).json({ message: 'Server error reporting incident', error: error.message });
  }
};


const getIncidents = async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 20;
    const skip = (page - 1) * limit;
    const { type, severity } = req.query;

    let query = {};
    if (type) query.type = type;
    if (severity) query.severity = severity;

    const incidents = await Incident.find(query)
      .populate('userId', 'username firstName lastName')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit);

    const total = await Incident.countDocuments(query);

    res.json({
      incidents,
      currentPage: page,
      totalPages: Math.ceil(total / limit),
      totalIncidents: total
    });
  } catch (error) {
    console.error('Get incidents error:', error);
    res.status(500).json({ message: 'Server error fetching incidents' });
  }
};

const getUserIncidents = async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const skip = (page - 1) * limit;

    const incidents = await Incident.find({ userId: req.user._id })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit);

    const total = await Incident.countDocuments({ userId: req.user._id });

    res.json({
      incidents,
      currentPage: page,
      totalPages: Math.ceil(total / limit),
      totalIncidents: total
    });
  } catch (error) {
    console.error('Get user incidents error:', error);
    res.status(500).json({ message: 'Server error fetching user incidents' });
  }
};

const getNearbyIncidents = async (req, res) => {
  try {
    const lat = parseFloat(req.query.lat);
    const lng = parseFloat(req.query.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      return res.status(400).json({ message: 'Latitude and longitude are required' });
    }

    const maxDistance = Math.min(Math.max(parseInt(req.query.maxDistance, 10) || 5000, 100), 20000);
    const days = Math.min(Math.max(parseInt(req.query.days, 10) || 7, 1), 30);
    const cacheKey = `incidents:nearby:${lat.toFixed(3)}:${lng.toFixed(3)}:${maxDistance}:${days}`;

    const incidents = await cache.wrap(cacheKey, NEARBY_TTL_MS, async () => {
      const dateFilter = new Date();
      dateFilter.setDate(dateFilter.getDate() - days);
      return Incident.find({
        createdAt: { $gte: dateFilter },
        location: {
          $near: {
            $geometry: {
              type: 'Point',
              coordinates: [lng, lat],
            },
            $maxDistance: maxDistance,
          },
        },
      })
        // images: app photos, and a WhatsApp report's photos only once an admin verified it.
        .select('type description severity location createdAt images isVerified')
        .limit(50)
        .lean();
    });

    res.json(incidents);
  } catch (error) {
    console.error('Get nearby incidents error:', error);
    res.status(500).json({ message: 'Server error fetching nearby incidents' });
  }
};

const updateIncident = async (req, res) => {
  try {
    // isVerified is not taken from the reporter: only an admin verifies (PUT /api/admin/incidents/:id).
    const { description, severity } = req.body;
    
    const incident = await Incident.findOneAndUpdate(
      { _id: req.params.id, userId: req.user._id },
      { description, severity, updatedAt: Date.now() },
      { new: true, runValidators: true }
    );

    if (!incident) {
      return res.status(404).json({ message: 'Incident not found' });
    }

    res.json(incident);
  } catch (error) {
    console.error('Update incident error:', error);
    res.status(500).json({ message: 'Server error updating incident' });
  }
};

const deleteIncident = async (req, res) => {
  try {
    const incident = await Incident.findOneAndDelete({ 
      _id: req.params.id, 
      userId: req.user._id 
    }).select('+media');

    if (!incident) {
      return res.status(404).json({ message: 'Incident not found' });
    }

    // A WhatsApp report's photos and voice notes go with it.
    await incidentMedia.removeAllFor(incident);
    res.json({ message: 'Incident deleted successfully' });
  } catch (error) {
    console.error('Delete incident error:', error);
    res.status(500).json({ message: 'Server error deleting incident' });
  }
};

module.exports = {
  reportIncident,
  getIncidents,
  getUserIncidents,
  getNearbyIncidents,
  updateIncident,
  deleteIncident
};
