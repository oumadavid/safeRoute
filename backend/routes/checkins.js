const express = require('express');
const router = express.Router();
const Checkin = require('../models/Checkin');
const { protect } = require('../middlewares/auth');
const liveShare = require('../services/liveShareService');
const emailService = require('../services/emailService');
const lifecycle = require('../services/checkinLifecycle');
const CheckinNotification = require('../models/CheckinNotification');

router.use(protect);

// Serialise a checkin document into what the frontend expects
const toFrontend = (checkin) => {
  const obj = checkin.toObject ? checkin.toObject() : checkin;
  obj.location = obj.locationString || 'Current Location';
  return obj;
};

/**
 * Add `whatsappNotifications` to each check-in: one entry per WhatsApp message to a contact
 * ({ contactId, event, status, reason, at }), so the web app shows how each contact was told.
 */
const withWhatsApp = async (checkins) => {
  const list = checkins.map(toFrontend);
  const notes = await CheckinNotification.find({ checkinId: { $in: list.map((c) => c._id) } })
    .select('checkinId contactId event status reason updatedAt').sort({ createdAt: 1 }).lean();
  const byCheckin = new Map();
  for (const note of notes) {
    const key = String(note.checkinId);
    if (!byCheckin.has(key)) byCheckin.set(key, []);
    byCheckin.get(key).push({
      contactId: String(note.contactId),
      event: note.event,
      status: note.status,
      reason: note.reason || null,
      at: note.updatedAt,
    });
  }
  return list.map((c) => ({ ...c, whatsappNotifications: byCheckin.get(String(c._id)) || [] }));
};

// POST /checkins/start
router.post('/start', async (req, res) => {
  try {
    const { location, duration, contactsNotified, shareLive, coords } = req.body;
    const hasCoords =
      coords && Number.isFinite(Number(coords.lng)) && Number.isFinite(Number(coords.lat));

    // Validates 5–240 minutes and the contacts, ends any other active check-in, and tells
    // WhatsApp contacts in the background.
    const populated = await lifecycle.startCheckin({
      userId: req.user.id,
      contactIds: contactsNotified,
      durationMinutes: duration,
      locationLabel: location,
      coords: hasCoords ? coords : undefined,
      source: 'web',
    });
    const saved = populated;
    const endTime = populated.endTime;
    const contactIds = (populated.contactsNotified || []).map((c) => c._id);

    let live = null;
    const wantLive = shareLive !== false && req.user.appSettings?.emergencyLocationSharing !== false;
    if (wantLive && hasCoords) {
      const session = await liveShare.startSession({
        user: req.user,
        kind: 'checkin',
        durationMinutes: duration,
        includeLocation: true,
        coords: coords && Number.isFinite(coords.lat) ? coords : undefined,
        contactIds,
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
    if (error instanceof lifecycle.CheckinError) return res.status(error.status).json({ message: error.message });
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
    res.json(await withWhatsApp(checkins));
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
    res.json(active ? (await withWhatsApp([active]))[0] : null);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

const sendLifecycleError = (res, error, route) => {
  if (error instanceof lifecycle.CheckinError) {
    return res.status(error.status).json({ message: error.message, code: error.code });
  }
  console.error(`${route} error:`, error);
  return res.status(500).json({ message: error.message });
};

// POST /checkins/:id/complete — arrived. Works on an active check-in, or one that expired within
// the last 24 hours (then contacts get "arrived safely (late)"). Older ones get 409.
router.post('/:id/complete', async (req, res) => {
  try {
    const { checkin } = await lifecycle.completeCheckin({ userId: req.user.id, checkinId: req.params.id });
    res.json(toFrontend(checkin));
  } catch (error) {
    sendLifecycleError(res, error, 'POST /checkins/:id/complete');
  }
});

// POST /checkins/:id/cancel — end an active check-in without arriving; contacts are told.
router.post('/:id/cancel', async (req, res) => {
  try {
    const checkin = await lifecycle.cancelCheckin({ userId: req.user.id, checkinId: req.params.id });
    res.json(toFrontend(checkin));
  } catch (error) {
    sendLifecycleError(res, error, 'POST /checkins/:id/cancel');
  }
});

// POST /checkins/:id/extend — 5 to 60 minutes; never past 240 minutes in total.
router.post('/:id/extend', async (req, res) => {
  try {
    const checkin = await lifecycle.extendCheckin({
      userId: req.user.id,
      checkinId: req.params.id,
      minutes: req.body.extraDuration === undefined ? 15 : req.body.extraDuration,
    });
    res.json(toFrontend(checkin));
  } catch (error) {
    sendLifecycleError(res, error, 'POST /checkins/:id/extend');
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
