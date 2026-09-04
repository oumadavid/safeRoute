const express = require('express');
const router = express.Router();
const Checkin = require('../models/Checkin');
const { protect } = require('../middlewares/auth');
const liveShare = require('../services/liveShareService');
const emailService = require('../services/emailService');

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
    const { location, duration, contactsNotified, shareLive, coords } = req.body;

    const mockLocation = {
      type: 'Point',
      coordinates:
        coords && Number.isFinite(coords.lng) && Number.isFinite(coords.lat)
          ? [coords.lng, coords.lat]
          : [-73.935242, 40.730610],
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

    let live = null;
    const wantLive = shareLive !== false && req.user.appSettings?.emergencyLocationSharing !== false;
    if (wantLive) {
      const session = await liveShare.startSession({
        user: req.user,
        kind: 'checkin',
        durationMinutes: duration,
        includeLocation: true,
        coords: coords && Number.isFinite(coords.lat) ? coords : undefined,
        contactIds: contactsNotified || [],
        checkinId: saved._id,
      });

      const contactEmails = (populated.contactsNotified || [])
        .map((c) => c.email)
        .filter(Boolean);
      await liveShare.addMatchingAppUsers(session, contactEmails);

      const url = liveShare.liveUrl(session.token);
      const untilLabel = endTime.toLocaleString();
      const userName = liveShare.displayName(req.user);
      for (const contact of populated.contactsNotified || []) {
        if (!contact.email) continue;
        emailService
          .sendCheckinLiveEmail(contact.email, contact.name || 'there', userName, url, untilLabel)
          .catch((err) => console.error('Check-in live email failed:', err.message));
      }
      live = liveShare.toOwner(session);
    }

    const payload = toFrontend(populated);
    payload.liveShare = live;
    res.status(201).json(payload);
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
    await liveShare.stopByCheckinId(checkin._id);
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
    await liveShare.extendByCheckinId(checkin._id, newEnd);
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
