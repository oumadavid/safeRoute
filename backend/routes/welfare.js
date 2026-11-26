/**
 * The student's welfare checks in the app (Sprint 5). Everything is scoped to the signed-in user.
 *   GET  /api/welfare/open          checks waiting for an answer (pending, or escalated and still answerable)
 *   POST /api/welfare/:id/answer    { answer: safe | need_help | call_me, location?: { lat, lng } }
 *   GET  /api/welfare/history       recent checks: who asked, when, and the outcome
 */
const express = require('express');
const WelfareCheck = require('../models/WelfareCheck');
const welfareStudent = require('../services/welfareStudent');
const { protect } = require('../middlewares/auth');

const router = express.Router();
router.use(protect);

const HISTORY_DAYS = 30;
const ownerId = (req) => req.user._id || req.user.id;

const publicCheck = (c) => ({
  _id: c._id,
  requesterName: c.requesterName,
  createdAt: c.createdAt,
  expiresAt: c.expiresAt,
  status: c.status,
  answer: c.answer,
  answeredAt: c.answeredAt,
  answeredVia: c.answeredVia,
  escalatedAt: c.escalatedAt,
  contactReachedByName: c.contactReachedByName,
  sosIncidentId: c.sosIncidentId,
});

router.get('/open', async (req, res) => {
  try {
    const open = await welfareStudent.openChecksFor(ownerId(req));
    res.json({ success: true, data: open.map(publicCheck) });
  } catch (error) {
    console.error('GET /welfare/open error:', error.message);
    res.status(500).json({ success: false, message: 'Could not load safety checks.' });
  }
});

router.post('/:id/answer', async (req, res) => {
  const { answer, location } = req.body || {};
  if (!welfareStudent.ANSWERS.includes(answer)) {
    return res.status(400).json({ success: false, message: 'answer must be safe, need_help or call_me' });
  }
  try {
    let check;
    try {
      check = await WelfareCheck.findOne({ _id: req.params.id, userId: ownerId(req) }).lean();
    } catch (err) {
      if (err.name !== 'CastError') throw err;
    }
    if (!check) return res.status(404).json({ success: false, message: 'Safety check not found' });

    const coords = location && Number.isFinite(Number(location.lat)) && Number.isFinite(Number(location.lng))
      ? { lat: Number(location.lat), lng: Number(location.lng) }
      : undefined;
    const result = await welfareStudent.answerChecks({
      userId: ownerId(req), answer, via: 'app', checkIds: [check._id], location: coords,
    });
    const recorded = result.recorded[0];
    // NEED HELP still opened (or found) the SOS even if this check was already answered.
    if (!recorded && answer !== 'need_help') {
      return res.status(409).json({ success: false, message: 'This safety check is already answered or closed.' });
    }
    return res.json({
      success: true,
      check: publicCheck(recorded ? recorded.check : check),
      late: Boolean(recorded && recorded.late),
      sos: result.sos ? { opened: result.sos.opened, incidentId: result.sos.incident && result.sos.incident._id, live: result.sos.live } : null,
      sosOpen: result.sosOpen,
    });
  } catch (error) {
    console.error('POST /welfare/:id/answer error:', error.message);
    return res.status(500).json({ success: false, message: 'Could not record the answer.' });
  }
});

router.get('/history', async (req, res) => {
  try {
    const since = new Date(Date.now() - HISTORY_DAYS * 24 * 60 * 60 * 1000);
    const checks = await WelfareCheck.find({ userId: ownerId(req), createdAt: { $gte: since } })
      .sort({ createdAt: -1 }).limit(50).lean();
    res.json({ success: true, data: checks.map(publicCheck) });
  } catch (error) {
    console.error('GET /welfare/history error:', error.message);
    res.status(500).json({ success: false, message: 'Could not load safety check history.' });
  }
});

module.exports = router;
