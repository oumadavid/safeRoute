/**
 * Incident reports from WhatsApp (Sprint 6), for a student whose WhatsApp is linked and opted in:
 *   REPORT [type word] <what happened>   creates one unverified Incident (source 'whatsapp') now
 *   a location pin                       sent within ATTACH_WINDOW_MS, sets the report's location
 *   photos / voice notes                 sent within ATTACH_WINDOW_MS, attach to it (incidentReportMedia)
 *   CANCEL REPORT                        within CANCEL_WINDOW_MS: deletes the text, media and transcript,
 *                                        keeping a tombstone (identity, time, cancelled)
 * Location: a pin, else a live share or app location from the last FRESH_LOCATION_MS, else none (the
 * report is then off the map and out of route scores). Never invented.
 * Nearby users are alerted only after the cancel window, and only for reports with a location.
 * Settings are in config/incidentIntake.js.
 */
const Incident = require('../models/Incident');
const ReportTombstone = require('../models/ReportTombstone');
const config = require('../config/incidentIntake');
const incidentMedia = require('./incidentMedia');
const notificationService = require('./notificationService');
const { commandText, freshLocationFor } = require('./sosService');
const { reports: wording } = require('./whatsappWording');

const HOUR_MS = 60 * 60 * 1000;
const minutes = (ms) => Math.round(ms / 60000);

// The first word after REPORT can name the type; anything else is 'other'. The full text is kept.
const TYPE_WORDS = {
  theft: 'theft', stolen: 'theft', steal: 'theft', robbery: 'theft', robbed: 'theft', mugging: 'theft', mugged: 'theft',
  fire: 'fire_hazard', smoke: 'fire_hazard',
  medical: 'medical_emergency', injured: 'medical_emergency', injury: 'medical_emergency', ambulance: 'medical_emergency',
  suspicious: 'suspicious_activity',
  vandalism: 'vandalism', damage: 'vandalism', damaged: 'vandalism',
  'break-in': 'unauthorized_access', breakin: 'unauthorized_access', access: 'unauthorized_access',
  trespass: 'unauthorized_access', trespassing: 'unauthorized_access', intruder: 'unauthorized_access',
};

function parseReport(text) {
  const match = String(text || '').trim().match(/^report\b[\s:,.-]*([\s\S]*)$/i);
  if (!match) return null;
  const rest = match[1].replace(/\s+/g, ' ').trim();
  const first = (rest.split(' ')[0] || '').toLowerCase().replace(/[^a-z-]/g, '');
  return { text: rest, type: TYPE_WORDS[first] || 'other' };
}

const isCancelReport = (text) => /^CANCEL( MY)? REPORT$/.test(commandText(text));

const isStudent = (identity) => Boolean(identity && identity.userId);
const optedIn = (identity) => Boolean(identity && identity.optIn && identity.optIn.status === 'opted_in');

/** The student's report still open for attachments, newest first. */
async function openReportFor(identity, now = new Date()) {
  return Incident.findOne({ reporterIdentityId: identity._id, source: 'whatsapp', attachUntil: { $gt: now } })
    .sort({ createdAt: -1 });
}

async function reportsThisHour(identity, now) {
  const since = new Date(now.getTime() - HOUR_MS);
  const [live, cancelled] = await Promise.all([
    Incident.countDocuments({ userId: identity.userId, source: 'whatsapp', createdAt: { $gte: since } }),
    ReportTombstone.countDocuments({ reporterIdentityId: identity._id, reportedAt: { $gte: since } }),
  ]);
  return live + cancelled;
}

function savedReply(incident) {
  return wording.saved({
    type: incident.type,
    hasLocation: Boolean(incident.location && incident.location.coordinates),
    attachMinutes: minutes(config.ATTACH_WINDOW_MS),
    cancelMinutes: minutes(config.CANCEL_WINDOW_MS),
  });
}

/** Create the report for REPORT <text>. Returns { body, incident }. */
async function createReport({ identity, parsed, messageId, now = new Date() }) {
  // A retried webhook for the same REPORT gets the same answer.
  const existing = await Incident.findOne({ reportMessageId: messageId });
  if (existing) return { body: savedReply(existing), incident: existing };

  if (await reportsThisHour(identity, now) >= config.REPORTS_PER_HOUR) return { body: wording.tooMany };

  const where = await freshLocationFor(identity.userId, now, config.FRESH_LOCATION_MS);
  try {
    const incident = await Incident.create({
      userId: identity.userId,
      source: 'whatsapp',
      type: parsed.type,
      description: parsed.text ? parsed.text.slice(0, config.DESCRIPTION_MAX_CHARS) : 'Reported on WhatsApp without text.',
      descriptionSource: parsed.text ? 'text' : 'none',
      ...(where ? { location: { type: 'Point', coordinates: [where.lng, where.lat] } } : {}),
      locationSource: where ? where.source : 'none',
      isVerified: false,
      severity: 'medium',
      reporterIdentityId: identity._id,
      reportMessageId: messageId,
      attachUntil: new Date(now.getTime() + config.ATTACH_WINDOW_MS),
      cancelUntil: new Date(now.getTime() + config.CANCEL_WINDOW_MS),
      createdAt: now,
      updatedAt: now,
    });
    return { body: savedReply(incident), incident };
  } catch (err) {
    if (err && err.code === 11000) {
      const again = await Incident.findOne({ reportMessageId: messageId });
      if (again) return { body: savedReply(again), incident: again };
    }
    throw err;
  }
}

/** A location pin: set it on the open report (a pin beats an app or live-share location). */
async function attachLocation({ identity, location, now = new Date() }) {
  const open = await openReportFor(identity, now);
  if (!open) return { body: wording.sendReportFirst(minutes(config.ATTACH_WINDOW_MS)) };
  await Incident.updateOne(
    { _id: open._id },
    { $set: { location: { type: 'Point', coordinates: [location.lng, location.lat] }, locationSource: 'whatsapp_pin', updatedAt: now } }
  );
  return { body: wording.locationAdded };
}

/** CANCEL REPORT: delete the newest report if still inside the cancel window; keep a tombstone. */
async function cancelReport({ identity, now = new Date() }) {
  const latest = await Incident.findOne({ reporterIdentityId: identity._id, source: 'whatsapp' })
    .sort({ createdAt: -1 }).select('_id cancelUntil createdAt').lean();
  if (!latest) return { body: wording.nothingToCancel };
  const deleted = await Incident.findOneAndDelete({ _id: latest._id, cancelUntil: { $gt: now } }).select('+media');
  if (!deleted) return { body: wording.cancelTooLate(minutes(config.CANCEL_WINDOW_MS)) };
  await ReportTombstone.create({ reporterIdentityId: identity._id, reportedAt: deleted.createdAt, cancelledAt: now });
  await incidentMedia.removeAllFor(deleted);
  return { body: wording.cancelled };
}

// Filled in by the media step: ({ identity, message, incident, now }) => { body } | { body: null }.
let mediaHandler = null;
function onMedia(fn) {
  mediaHandler = fn;
}

/**
 * Handle a report-related WhatsApp message. Returns { body } (body null = answered later), or null
 * when the message is not about a report.
 */
async function handleReportMessage({ identity, message, now = new Date() }) {
  const text = message.text || '';
  const parsed = parseReport(text);
  const cancel = isCancelReport(text);
  const hasMedia = Array.isArray(message.media) && message.media.length > 0;
  const hasPin = Boolean(message.location);
  if (!parsed && !cancel && !hasMedia && !hasPin) return null;

  // Media or a pin from someone who is not a linked student is not a report: leave it to the default reply.
  if (!isStudent(identity)) return parsed || cancel ? { body: wording.notStudent } : null;
  if (!optedIn(identity)) return { body: wording.notOptedIn };

  if (cancel) return cancelReport({ identity, now });

  let created = null;
  if (parsed) {
    created = await createReport({ identity, parsed, messageId: message.id, now });
    if (!created.incident) return created; // refused (limit)
  }
  if (hasPin) return attachLocation({ identity, location: message.location, now });
  if (hasMedia) {
    const incident = created ? created.incident : await openReportFor(identity, now);
    if (!incident) return { body: wording.sendReportFirst(minutes(config.ATTACH_WINDOW_MS)) };
    if (mediaHandler) {
      const result = await mediaHandler({ identity, message, incident, now, confirmation: created && created.body });
      if (result) return result;
    }
  }
  return created ? { body: created.body } : null;
}

/**
 * Alert nearby users about WhatsApp reports whose cancel window has passed, once each, and only for
 * reports with a location (run by the watcher). Same alert as an app report.
 */
async function alertNearbyDue(now = new Date()) {
  const due = await Incident.find({
    source: 'whatsapp',
    cancelUntil: { $lte: now },
    createdAt: { $gte: new Date(now.getTime() - config.NEARBY_ALERT_MAX_AGE_MS) },
    nearbyNotifiedAt: { $exists: false },
    'location.coordinates': { $exists: true },
  }).select('_id').limit(50).lean();
  let count = 0;
  for (const { _id } of due) {
    const incident = await Incident.findOneAndUpdate(
      { _id, nearbyNotifiedAt: { $exists: false } },
      { $set: { nearbyNotifiedAt: now } },
      { new: true }
    );
    if (!incident) continue; // another watcher pass claimed it
    count += 1;
    try {
      const result = await notificationService.notifyNearbyIncident({ incident, reporterId: incident.userId });
      const io = notificationService.getIo();
      if (io && result && result.userIds) result.userIds.forEach((id) => io.to(`user-${id}`).emit('new-incident', { incident }));
    } catch (err) {
      console.error('[incident-reports] nearby alert failed:', err.message);
    }
  }
  return count;
}

module.exports = {
  TYPE_WORDS,
  alertNearbyDue,
  cancelReport,
  createReport,
  handleReportMessage,
  isCancelReport,
  onMedia,
  openReportFor,
  parseReport,
};
