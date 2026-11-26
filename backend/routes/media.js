/**
 * GET /api/media/:publicId — a photo or voice note from a WhatsApp incident report (Sprint 6).
 *   photo of a verified report   public (like app images), by its unguessable id
 *   photo of an unverified one   admins only
 *   voice note                   admins only, always
 * Admins send their bearer token (the admin screen fetches the file and shows it from memory).
 */
const express = require('express');
const Incident = require('../models/Incident');
const incidentMedia = require('../services/incidentMedia');
const { protect } = require('../middlewares/auth');

const router = express.Router();

/** Run `protect`; true when it let the request through (otherwise it has already answered 401/403). */
async function runProtect(req, res) {
  let passed = false;
  await protect(req, res, () => { passed = true; });
  return passed;
}

router.get('/:publicId', async (req, res) => {
  try {
    const { publicId } = req.params;
    if (!/^[0-9a-f]{32}$/.test(publicId)) return res.status(404).json({ message: 'Not found' });
    const incident = await Incident.findOne({ 'media.publicId': publicId }).select('+media isVerified source').lean();
    const item = incident && (incident.media || []).find((m) => m.publicId === publicId);
    if (!item || item.status !== 'stored' || !item.fileId) return res.status(404).json({ message: 'Not found' });

    const isPublic = item.kind === 'image' && incident.isVerified === true;
    if (!isPublic) {
      const authed = await runProtect(req, res);
      if (!authed) return undefined; // protect already answered 401
      if (!req.user || req.user.role !== 'admin') return res.status(403).json({ message: 'Admins only' });
    }

    res.set('Content-Type', item.contentType || 'application/octet-stream');
    res.set('Cache-Control', isPublic ? 'public, max-age=3600' : 'private, no-store');
    res.set('X-Content-Type-Options', 'nosniff');
    if (item.size) res.set('Content-Length', String(item.size));
    const stream = incidentMedia.openStream(item.fileId);
    stream.on('error', () => { if (!res.headersSent) res.status(404).end(); else res.end(); });
    return stream.pipe(res);
  } catch (error) {
    console.error('GET /media error:', error.message);
    return res.status(500).json({ message: 'Could not load the file' });
  }
});

module.exports = router;
