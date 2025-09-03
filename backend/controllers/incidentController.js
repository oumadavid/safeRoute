const Incident = require('../models/Incident');
const Notification = require('../models/Notification');

const reportIncident = async (req, res) => {
  try {
    const { type, location, description, severity, images } = req.body;
    
    const incident = await Incident.create({
      userId: req.user._id,
      type,
      location: {
        type: 'Point',
        coordinates: [location.lng, location.lat]
      },
      description,
      severity: severity || 'medium',
      images: images || []
    });

    // Create notification for nearby users (simplified)
    const notification = await Notification.create({
      userId: req.user._id,
      type: 'incident_alert',
      title: `New ${type} reported`,
      message: description || `A ${type} has been reported in your area.`,
      relatedId: incident._id
    });

    // Emit real-time update via Socket.io
    if (req.io) {
      req.io.emit('new-incident', {
        incident,
        notification: {
          title: notification.title,
          message: notification.message
        }
      });
    }

    res.status(201).json(incident);
  } catch (error) {
    console.error('Report incident error:', error);
    res.status(500).json({ message: 'Server error reporting incident' });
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