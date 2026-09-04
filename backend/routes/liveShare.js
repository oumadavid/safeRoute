const express = require('express');
const router = express.Router();
const { protect } = require('../middlewares/auth');
const liveShare = require('../services/liveShareService');

router.get('/public/:token', async (req, res) => {
  try {
    const data = await liveShare.getPublicByToken(String(req.params.token || ''));
    if (!data) return res.status(404).json({ message: 'This live share link is invalid.' });
    res.json(data);
  } catch (error) {
    console.error('Live share public error:', error);
    res.status(500).json({ message: 'Could not load live location.' });
  }
});

router.use(protect);

router.get('/active', async (req, res) => {
  try {
    const session = await liveShare.getActiveForUser(req.user._id);
    res.json({ session: session ? liveShare.toOwner(session) : null });
  } catch (error) {
    console.error('Live share active error:', error);
    res.status(500).json({ message: 'Could not load live share.' });
  }
});

router.get('/watching', async (req, res) => {
  try {
    const sessions = await liveShare.listWatching(req.user._id);
    res.json({ sessions });
  } catch (error) {
    console.error('Live share watching error:', error);
    res.status(500).json({ message: 'Could not load shared locations.' });
  }
});

router.post('/start', async (req, res) => {
  try {
    const { kind, durationMinutes, destination, coords } = req.body;
    if (!['walk', 'checkin', 'sos'].includes(kind)) {
      return res.status(400).json({ message: 'kind must be walk, checkin, or sos' });
    }

    const includeLocation =
      kind === 'sos' || kind === 'checkin'
        ? req.user.appSettings?.emergencyLocationSharing !== false
        : true;

    const session = await liveShare.startSession({
      user: req.user,
      kind,
      durationMinutes,
      destination,
      includeLocation,
      coords,
    });

    res.status(201).json({ session: liveShare.toOwner(session) });
  } catch (error) {
    console.error('Live share start error:', error);
    res.status(error.status || 500).json({ message: error.message || 'Could not start live share.' });
  }
});

router.post('/:id/ping', async (req, res) => {
  try {
    const session = await liveShare.ping(req.user._id, req.params.id, req.body || {}, req.user);
    res.json({ session: liveShare.toOwner(session) });
  } catch (error) {
    res.status(error.status || 500).json({ message: error.message || 'Could not update location.' });
  }
});

router.post('/:id/stop', async (req, res) => {
  try {
    const session = await liveShare.stopSession(req.user._id, req.params.id, req.user);
    res.json({ session: liveShare.toOwner(session) });
  } catch (error) {
    res.status(error.status || 500).json({ message: error.message || 'Could not stop live share.' });
  }
});

router.post('/:id/invite', async (req, res) => {
  try {
    const result = await liveShare.inviteByEmail(req.user, req.params.id, req.body?.email);
    const session = await liveShare.getActiveForUser(req.user._id);
    res.json({
      ...result,
      session: session ? liveShare.toOwner(session) : null,
    });
  } catch (error) {
    res.status(error.status || 500).json({ message: error.message || 'Could not send invite.' });
  }
});

module.exports = router;
