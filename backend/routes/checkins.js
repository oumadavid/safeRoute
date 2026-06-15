const express = require('express');
const router = express.Router();
const Checkin = require('../models/Checkin');
const { protect } = require('../middlewares/auth');

router.use(protect);

// Serialise a checkin document into what the frontend expects
const toFrontend = (checkin) => {
  const obj = checkin.toObject ? checkin.toObject() : checkin;
  obj.location = obj.locationString || 'Current Location';
  return obj;
};

// POST /checkins/start
router.post('/start', async (req, res) => {
  try {
    const { location, duration, contactsNotified } = req.body;

    const mockLocation = {
      type: 'Point',
      coordinates: [-73.935242, 40.730610]
    };

    const endTime = new Date();
    endTime.setMinutes(endTime.getMinutes() + duration);

    const checkin = new Checkin({
      userId: req.user.id,
      locationString: typeof location === 'string' && location.trim() ? location.trim() : 'Current Location',
      location: mockLocation,
      duration,
      endTime,
      contactsNotified,
      status: 'active'
    });

    const saved = await checkin.save();
    const populated = await saved.populate('contactsNotified');
    res.status(201).json(toFrontend(populated));
  } catch (error) {
    console.error('POST /checkins/start error:', error);
    res.status(400).json({ message: error.message });
  }
});

// GET /checkins — history (most recent first, limit 20)
router.get('/', async (req, res) => {
  try {
    const checkins = await Checkin.find({ userId: req.user.id })
      .populate('contactsNotified')
      .sort({ startTime: -1 })
      .limit(20);
    res.json(checkins.map(toFrontend));
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// GET /checkins/active
router.get('/active', async (req, res) => {
  try {
    const active = await Checkin.findOne({
      userId: req.user.id,
      status: 'active',
      endTime: { $gt: new Date() }
    }).populate('contactsNotified');
    res.json(active ? toFrontend(active) : null);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// POST /checkins/:id/complete
router.post('/:id/complete', async (req, res) => {
  try {
    const checkin = await Checkin.findOne({ _id: req.params.id, userId: req.user.id });
    if (!checkin) return res.status(404).json({ message: 'Checkin not found' });
    checkin.status = 'completed';
    checkin.completedAt = new Date();
    await checkin.save();
    res.json(toFrontend(checkin));
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// POST /checkins/:id/extend
router.post('/:id/extend', async (req, res) => {
  try {
    const { extraDuration } = req.body;
    const checkin = await Checkin.findOne({ _id: req.params.id, userId: req.user.id });
    if (!checkin) return res.status(404).json({ message: 'Checkin not found' });
    const newEnd = new Date(checkin.endTime);
    newEnd.setMinutes(newEnd.getMinutes() + (extraDuration || 15));
    checkin.endTime = newEnd;
    await checkin.save();
    res.json(toFrontend(checkin));
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// DELETE /checkins/history — clear all non-active checkins
router.delete('/history', async (req, res) => {
  try {
    await Checkin.deleteMany({ userId: req.user.id, status: { $in: ['completed', 'expired'] } });
    res.json({ message: 'History cleared' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// DELETE /checkins/:id — delete a single history item
router.delete('/:id', async (req, res) => {
  try {
    const checkin = await Checkin.findOneAndDelete({ _id: req.params.id, userId: req.user.id });
    if (!checkin) return res.status(404).json({ message: 'Checkin not found' });
    res.json({ message: 'Deleted' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

module.exports = router;
