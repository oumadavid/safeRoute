const Checkin = require('../models/Checkin');

const createCheckin = async (req, res) => {
  try {
    const { location, message, duration } = req.body;
    
    const checkin = await Checkin.create({
      userId: req.user._id,
      location: {
        type: 'Point',
        coordinates: [location.lng, location.lat]
      },
      message,
      duration: duration || 60
    });

    res.status(201).json(checkin);
  } catch (error) {
    console.error('Create checkin error:', error);
    res.status(500).json({ message: 'Server error creating checkin' });
  }
};

const getUserCheckins = async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const skip = (page - 1) * limit;

    const checkins = await Checkin.find({ userId: req.user._id })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit);

    const total = await Checkin.countDocuments({ userId: req.user._id });

    res.json({
      checkins,
      currentPage: page,
      totalPages: Math.ceil(total / limit),
      totalCheckins: total
    });
  } catch (error) {
    console.error('Get user checkins error:', error);
    res.status(500).json({ message: 'Server error fetching checkins' });
  }
};

const updateCheckin = async (req, res) => {
  try {
    const { isSafe, completed } = req.body;
    
    const checkin = await Checkin.findOneAndUpdate(
      { _id: req.params.id, userId: req.user._id },
      { isSafe, completed, updatedAt: Date.now() },
      { new: true, runValidators: true }
    );

    if (!checkin) {
      return res.status(404).json({ message: 'Checkin not found' });
    }

    res.json(checkin);
  } catch (error) {
    console.error('Update checkin error:', error);
    res.status(500).json({ message: 'Server error updating checkin' });
  }
};

const sendAlert = async (req, res) => {
  try {
    const { message, contacts } = req.body;
    
    // In a real application, you would integrate with SMS/email services here
    console.log('Safety alert:', {
      userId: req.user._id,
      message,
      contacts,
      timestamp: new Date()
    });

    // Update checkin to mark as unsafe and notified
    await Checkin.findOneAndUpdate(
      { _id: req.params.id, userId: req.user._id },
      { 
        isSafe: false, 
        notifiedContacts: contacts,
        updatedAt: Date.now() 
      }
    );

    res.json({ message: 'Safety alert sent successfully' });
  } catch (error) {
    console.error('Send alert error:', error);
    res.status(500).json({ message: 'Server error sending alert' });
  }
};

module.exports = {
  createCheckin,
  getUserCheckins,
  updateCheckin,
  sendAlert
};