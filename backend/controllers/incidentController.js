const Incident = require('../models/Incident');
const Notification = require('../models/Notification');
const User = require('../models/User');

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

    // 🟢 Create a global notification object (not tied to one user)
    const notification = {
      type: 'incident_alert',
      title: `New ${type.replace('_', ' ')} reported`,
      message: description || `A ${type} has been reported in your area.`,
      relatedId: incident._id,
      isRead: false,
      createdAt: new Date()
    };

    // // Option 1: Broadcast only (real-time, no DB save)
    // if (req.io) {
    //   req.io.emit('new-notification', notification);
    // }

    // Option 2 (Recommended): Save a copy for all users
    const users = await User.find({}, '_id');
    const notifications = users.map(u => ({
       ...notification,
       userId: u._id
     }));
     await Notification.insertMany(notifications);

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
    const { lat, lng, maxDistance = 5000, days = 7 } = req.query;
    
    if (!lat || !lng) {
      return res.status(400).json({ message: 'Latitude and longitude are required' });
    }

    const dateFilter = new Date();
    dateFilter.setDate(dateFilter.getDate() - parseInt(days));

    const incidents = await Incident.find({
      createdAt: { $gte: dateFilter },
      location: {
        $near: {
          $geometry: {
            type: "Point",
            coordinates: [parseFloat(lng), parseFloat(lat)]
          },
          $maxDistance: parseInt(maxDistance)
        }
      }
    }).populate('userId', 'username firstName lastName');

    res.json(incidents);
  } catch (error) {
    console.error('Get nearby incidents error:', error);
    res.status(500).json({ message: 'Server error fetching nearby incidents' });
  }
};

const updateIncident = async (req, res) => {
  try {
    const { description, severity, isVerified } = req.body;
    
    const incident = await Incident.findOneAndUpdate(
      { _id: req.params.id, userId: req.user._id },
      { description, severity, isVerified, updatedAt: Date.now() },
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
    });

    if (!incident) {
      return res.status(404).json({ message: 'Incident not found' });
    }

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