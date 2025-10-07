const express = require('express');
const router = express.Router();
const Checkin = require('../models/Checkin');
const { protect } = require('../middlewares/auth');

router.use(protect);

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
      location: mockLocation,
      duration,
      endTime,
      contactsNotified,
      status: 'active'
    });

    const newCheckin = await checkin.save();
    
    // Convert to plain object and modify location for frontend
    const responseCheckin = newCheckin.toObject();
    responseCheckin.location = typeof location === 'string' ? location : 'Current Location';
    
    res.status(201).json(responseCheckin);
  } catch (error) {
    console.error('POST /checkins/start error:', error);
    res.status(400).json({ message: error.message });
  }
});

// GET /checkins - Get all checkins
router.get('/', async (req, res) => {
  try {
    const checkins = await Checkin.find({ userId: req.user.id }).populate('contactsNotified').sort({ startTime: -1 });
    
    // Convert location objects to strings for frontend
    const formattedCheckins = checkins.map(checkin => {
      const checkinObj = checkin.toObject();
      checkinObj.location = 'Current Location'; // Or use coordinates if you prefer
      return checkinObj;
    });
    
    res.json(formattedCheckins);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// GET /checkins/active - Get active checkin
router.get('/active', async (req, res) => {
  try {
    const activeCheckin = await Checkin.findOne({
      userId: req.user.id, 
      status: 'active',
      endTime: { $gt: new Date() }
    }).populate('contactsNotified');
    
    if (activeCheckin) {
      const activeCheckinObj = activeCheckin.toObject();
      activeCheckinObj.location = 'Current Location'; // Convert to string
      res.json(activeCheckinObj);
    } else {
      res.json(null);
    }
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// POST /checkins/:id/complete - Complete checkin
router.post('/:id/complete', async (req, res) => {
  try {
    const checkin = await Checkin.findById({
      _id: req.params.id,
      userId: req.user.id
    });
    if (!checkin) {
      return res.status(404).json({ message: 'Checkin not found' });
    }

    checkin.status = 'completed';
    checkin.completedAt = new Date();
    await checkin.save();

    const checkinObj = checkin.toObject();
    checkinObj.location = 'Current Location'; // Convert to string
    
    res.json(checkinObj);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// POST /checkins/:id/extend - Extend checkin time
router.post('/:id/extend', async (req, res) => {
  try {
    const { extraDuration } = req.body;
    const checkin = await Checkin.findById({
      _id: req.params.id,
      userId: req.user.id
    });
    
    if (!checkin) {
      return res.status(404).json({ message: 'Checkin not found' });
    }

    const newEndTime = new Date(checkin.endTime);
    newEndTime.setMinutes(newEndTime.getMinutes() + extraDuration);
    
    checkin.endTime = newEndTime;
    await checkin.save();

    const checkinObj = checkin.toObject();
    checkinObj.location = 'Current Location'; // Convert to string
    
    res.json(checkinObj);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

module.exports = router;