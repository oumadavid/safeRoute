/**
 * Photos and voice notes of WhatsApp incident reports, stored in MongoDB GridFS (bucket
 * `incidentMedia`), so they survive redeploys and are only served through /api/media with the
 * access rules there: audio is admin-only; a photo is public only once its report is verified.
 */
const crypto = require('crypto');
const mongoose = require('mongoose');
const Incident = require('../models/Incident');
const config = require('../config/incidentIntake');

const BUCKET = 'incidentMedia';

function bucket() {
  return new mongoose.mongo.GridFSBucket(mongoose.connection.db, { bucketName: BUCKET });
}

/** Bytes stored in the bucket. */
async function totalBytes() {
  const [row] = await mongoose.connection.db.collection(`${BUCKET}.files`)
    .aggregate([{ $group: { _id: null, total: { $sum: '$length' } } }]).toArray();
  return row ? row.total : 0;
}

/** Whether `size` more bytes fit under TOTAL_MEDIA_BYTES. */
async function hasRoomFor(size) {
  return (await totalBytes()) + size <= config.TOTAL_MEDIA_BYTES;
}

/** Store a buffer. Returns { fileId, publicId }. */
function store(buffer, { contentType, incidentId, kind }) {
  const publicId = crypto.randomBytes(16).toString('hex');
  return new Promise((resolve, reject) => {
    const upload = bucket().openUploadStream(publicId, {
      contentType,
      metadata: { incidentId, kind, publicId },
    });
    upload.once('error', reject);
    upload.once('finish', () => resolve({ fileId: upload.id, publicId }));
    upload.end(buffer);
  });
}

async function remove(fileId) {
  if (!fileId) return;
  try {
    await bucket().delete(new mongoose.Types.ObjectId(String(fileId)));
  } catch (err) {
    if (!/FileNotFound|File not found/i.test(String(err && err.message))) throw err;
  }
}

function openStream(fileId) {
  return bucket().openDownloadStream(new mongoose.Types.ObjectId(String(fileId)));
}

/** The public URL path of a photo (relative, like app images under uploads/). */
const photoPath = (publicId) => `api/media/${publicId}`;

/**
 * Keep `images` in step with verification for a WhatsApp report: its stored photos are listed (and so
 * shown wherever app images are) only while it is verified.
 */
async function syncPublicImages(incidentId) {
  const incident = await Incident.findById(incidentId).select('+media source isVerified').lean();
  if (!incident || incident.source !== 'whatsapp') return;
  const images = incident.isVerified
    ? (incident.media || []).filter((m) => m.kind === 'image' && m.status === 'stored').map((m) => photoPath(m.publicId))
    : [];
  await Incident.updateOne({ _id: incidentId }, { $set: { images } });
}

/** Delete every stored file of an incident (cancel, delete). */
async function removeAllFor(incident) {
  for (const m of (incident && incident.media) || []) {
    if (m.fileId) await remove(m.fileId).catch((err) => console.error('[incident-media] delete failed:', err.message));
  }
}

module.exports = {
  BUCKET,
  hasRoomFor,
  openStream,
  photoPath,
  remove,
  removeAllFor,
  store,
  syncPublicImages,
  totalBytes,
};
