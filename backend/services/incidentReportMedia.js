/**
 * Photos and voice notes attached to a WhatsApp incident report (Sprint 6). Runs in the background
 * after the webhook has answered, then sends the student one message with the result.
 *
 * For each file: claim it once (provider message id + index, so a retried webhook does nothing),
 * download it, decide what it really is from its bytes (never the name or claimed type), apply the
 * caps in config/incidentIntake.js (size, count per report, total storage, and for audio the
 * duration), store it in GridFS, and record it on the report. A report cancelled meanwhile keeps
 * nothing. A refused file is not stored.
 */
const Incident = require('../models/Incident');
const WhatsAppIdentity = require('../models/WhatsAppIdentity');
const config = require('../config/incidentIntake');
const incidentMedia = require('./incidentMedia');
const whatsappMedia = require('./whatsappMedia');
const { onMedia } = require('./incidentReports');
const { sendWhatsApp } = require('./whatsappOutbound');
const { sniff } = require('./mediaSniff');
const { reports: wording, mediaResults } = require('./whatsappWording');

// What to do with a file of a given real kind: (ctx) => Promise<{ ok, reason?, extra? }>.
// Audio is added by the voice-note step.
const kinds = {
  image: async ({ buffer, type }) => {
    if (!config.PHOTO.formats.includes(type.format)) return { ok: false, reason: 'not_allowed_type' };
    if (buffer.length > config.PHOTO.maxBytes) return { ok: false, reason: 'too_big_photo' };
    return { ok: true };
  },
};
function registerKind(kind, check) {
  kinds[kind] = check;
}
// After a file is stored (voice notes start transcription here).
const afterStore = {};
function onStored(kind, fn) {
  afterStore[kind] = fn;
}

const MAX_DOWNLOAD = Math.max(config.PHOTO.maxBytes, config.AUDIO.maxBytes);
const perReport = (kind) => (kind === 'audio' ? config.AUDIO.perReport : config.PHOTO.perReport);

async function release(incidentId, sourceKey) {
  await Incident.updateOne({ _id: incidentId }, { $pull: { media: { sourceKey } } });
}

/** One file. Returns { kind, ok, reason }. */
async function processItem({ incident, item, sourceKey, identity, now }) {
  const claimed = await Incident.findOneAndUpdate(
    { _id: incident._id, 'media.sourceKey': { $ne: sourceKey } },
    { $push: { media: { kind: /^audio\//.test(item.contentType) ? 'audio' : 'image', sourceKey, status: 'processing' } } },
    { new: true }
  ).select('_id');
  if (!claimed) return { skip: true }; // already handled, or the report is gone

  let buffer;
  try {
    buffer = await whatsappMedia.download(item, MAX_DOWNLOAD);
  } catch (err) {
    await release(incident._id, sourceKey);
    if (err.reason !== 'too_big') return { ok: false, reason: 'download_failed' };
    // Too big to download at all: word the refusal from the type the sender claimed (it is refused anyway).
    return { ok: false, reason: /^audio\//.test(item.contentType) ? 'too_big_audio' : 'too_big_photo' };
  }

  const type = sniff(buffer);
  const check = type && kinds[type.kind];
  if (!check) {
    await release(incident._id, sourceKey);
    return { ok: false, reason: 'not_allowed_type' };
  }
  const verdict = await check({ buffer, type, identity, incident, now });
  if (!verdict.ok) {
    await release(incident._id, sourceKey);
    return { kind: type.kind, ...verdict };
  }

  const current = await Incident.findById(incident._id).select('+media').lean();
  if (!current) return { skip: true };
  const sameKind = (current.media || []).filter((m) => m.kind === type.kind && m.sourceKey !== sourceKey && m.status !== 'deleted');
  if (sameKind.length >= perReport(type.kind)) {
    await release(incident._id, sourceKey);
    return { kind: type.kind, ok: false, reason: 'too_many' };
  }
  if (!(await incidentMedia.hasRoomFor(buffer.length))) {
    await release(incident._id, sourceKey);
    console.warn('[incident-media] storage cap reached; a file was refused');
    return { kind: type.kind, ok: false, reason: 'storage_full' };
  }

  const { fileId, publicId } = await incidentMedia.store(buffer, { contentType: type.contentType, incidentId: incident._id, kind: type.kind });
  const saved = await Incident.updateOne(
    { _id: incident._id, 'media.sourceKey': sourceKey },
    { $set: {
      'media.$.kind': type.kind,
      'media.$.status': 'stored',
      'media.$.fileId': fileId,
      'media.$.publicId': publicId,
      'media.$.contentType': type.contentType,
      'media.$.size': buffer.length,
      'media.$.storedAt': new Date(),
      ...(verdict.extra || {}),
    } }
  );
  if (!saved.matchedCount) {
    // Cancelled (or deleted) while we worked: keep nothing.
    await incidentMedia.remove(fileId);
    return { skip: true };
  }
  if (type.kind === 'image') await incidentMedia.syncPublicImages(incident._id); // in case it was already verified
  if (afterStore[type.kind]) {
    Promise.resolve(afterStore[type.kind]({ incidentId: incident._id, sourceKey, buffer, identity }))
      .catch((err) => console.error(`[incident-media] after-store ${type.kind} failed:`, err.message));
  }
  return { kind: type.kind, ok: true, notice: verdict.notice };
}

async function processMessage({ identity, message, incident, now }) {
  const results = [];
  for (let i = 0; i < message.media.length; i += 1) {
    const sourceKey = `${message.id}:${i}`;
    try {
      results.push(await processItem({ incident, item: message.media[i], sourceKey, identity, now }));
    } catch (err) {
      console.error('[incident-media] file failed:', err.message);
      await release(incident._id, sourceKey).catch(() => {});
      results.push({ ok: false, reason: 'download_failed' });
    }
  }
  const shown = results.filter((r) => !r.skip);
  if (!shown.length) return;
  const body = mediaResults(shown, { photoMax: config.PHOTO.perReport, audioMax: config.AUDIO.perReport, audioMaxMinutes: Math.round(config.AUDIO.maxSeconds / 60) });
  const fresh = await WhatsAppIdentity.findById(identity._id).lean();
  await sendWhatsApp({ identity: fresh, kind: 'message', body });
}

/** Called by the report handler for a message with media and an open report. */
onMedia(({ identity, message, incident, now, confirmation }) => {
  Promise.resolve()
    .then(() => processMessage({ identity, message, incident, now }))
    .catch((err) => console.error('[incident-media] processing failed:', err.message));
  // REPORT with a photo caption: confirm the report now; the photo result follows.
  return { body: confirmation || null };
});

module.exports = {
  onStored,
  processItem,
  registerKind,
  wording,
};
