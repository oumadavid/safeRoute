const Checkin = require('../models/Checkin');

// POST /api/checkins/start
const startCheckin = async (req, res) => {
  try {
    const { location, duration, contacts } = req.body;

    const newCheckin = new Checkin({
      userId: req.user._id,
      location,
      duration: duration || 30,
      status: 'active',
      startTime: new Date(),
      contactsNotified: contacts || []
    });

    await newCheckin.save();
    res.status(201).json(newCheckin);
  } catch (error) {
    console.error('Start check-in error:', error);
    res.status(500).json({ message: 'Server error starting check-in' });
  }
};

// GET /api/checkins
const getRecentCheckins = async (req, res) => {
  try {
    const checkins = await Checkin.find({ userId: req.user._id })
      .sort({ startTime: -1 })
      .limit(10);

    res.json(checkins);
  } catch (error) {
    console.error('Fetch check-ins error:', error);
    res.status(500).json({ message: 'Server error fetching check-ins' });
  }
};

// GET /api/checkins/active
const getActiveCheckin = async (req, res) => {
  try {
    const active = await Checkin.findOne({
      userId: req.user._id,
      status: 'active'
    });

    if (!active) return res.status(404).json({ message: 'No active check-in found' });
    res.json(active);
  } catch (error) {
    console.error('Get active check-in error:', error);
    res.status(500).json({ message: 'Server error fetching active check-in' });
  }
};

// POST /api/checkins/:id/extend
const extendCheckinDuration = async (req, res) => {
  try {
    const { extraMinutes } = req.body;

    const checkin = await Checkin.findOne({
      _id: req.params.id,
      userId: req.user._id,
      status: 'active'
    });

    if (!checkin) return res.status(404).json({ message: 'Active check-in not found' });

    checkin.duration += extraMinutes;
    await checkin.save();

    res.json(checkin);
  } catch (error) {
    console.error('Extend check-in error:', error);
    res.status(500).json({ message: 'Server error extending check-in' });
  }
};

// POST /api/checkins/:id/complete
const completeCheckin = async (req, res) => {
  try {
    const checkin = await Checkin.findOneAndUpdate(
      {
        _id: req.params.id,
        userId: req.user._id,
        status: 'active'
      },
      {
        status: 'completed',
        completedAt: new Date()
      },
      { new: true }
    );

    if (!checkin) return res.status(404).json({ message: 'Active check-in not found' });

    res.json(checkin);
  } catch (error) {
    console.error('Complete check-in error:', error);
    res.status(500).json({ message: 'Server error completing check-in' });
  }
};

module.exports = {
  startCheckin,
  getRecentCheckins,
  getActiveCheckin,
  extendCheckinDuration,
  completeCheckin
};
