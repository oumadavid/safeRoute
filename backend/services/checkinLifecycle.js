/**
 * The check-in (arrival watch) lifecycle, shared by the web routes and the WhatsApp commands:
 * start, complete (arrived, or arrived late), cancel, extend, and what happens at expiry.
 *
 * WhatsApp messages to contacts go through checkinNotifier (and so through the outbound rules):
 *   started, arrived, arrived late, cancelled  → WhatsApp only; a contact who cannot be reached
 *                                                is reported to the student in chat.
 *   not arrived (expiry)                       → WhatsApp to linked, opted-in contacts AND the
 *                                                existing SMS and email to every contact.
 * SMS and email never wait on WhatsApp.
 */
const Checkin = require('../models/Checkin');
const Contact = require('../models/Contact');
const User = require('../models/User');
const liveShare = require('./liveShareService');
const checkinWatcher = require('./checkinWatcher');
const notifier = require('./checkinNotifier');
const { studentNotes } = require('./whatsappWording');

const MIN_MINUTES = 5;
const MAX_MINUTES = 240;
const EXTEND_MIN = 5;
const EXTEND_MAX = 60;
// An expired check-in can still be completed as "arrived late" for this long after it expired.
const LATE_ARRIVAL_GRACE_MS = 24 * 60 * 60 * 1000;

class CheckinError extends Error {
  constructor(status, message, code) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function deadlineLabel(date) {
  return new Date(date).toLocaleTimeString('en-GB', { timeZone: 'Africa/Nairobi', hour: '2-digit', minute: '2-digit' });
}

async function studentName(userId) {
  const user = await User.findById(userId).select('firstName lastName').lean();
  return user ? `${user.firstName} ${user.lastName}`.trim() : 'A SafeRoute user';
}

function placeOf(checkin) {
  return checkin.destination || checkin.locationString || 'their destination';
}

async function varsFor(checkin) {
  return { studentName: await studentName(checkin.userId), place: placeOf(checkin), deadline: deadlineLabel(checkin.endTime) };
}

async function contactsOf(checkin) {
  const ids = (checkin.contactsNotified || []).map((c) => (c && c._id ? c._id : c));
  return Contact.find({ _id: { $in: ids } }).lean();
}

/**
 * Send `event` to the check-in's contacts in the background and, when some could not be reached on
 * WhatsApp, tell the student in chat. `reportRefusals: false` when the student was already told
 * (the WALK reply lists who will be reached).
 */
function notifyInBackground(checkin, event, { reportRefusals = true } = {}) {
  (async () => {
    const contacts = await contactsOf(checkin);
    if (!contacts.length) return;
    const results = await notifier.notifyContacts({ checkin, contacts, event, vars: await varsFor(checkin) });
    const missed = results.filter((r) => r.status === 'refused' || r.status === 'failed')
      .filter((r) => reportRefusals || r.status === 'failed');
    if (missed.length) {
      await notifier.tellStudent(checkin.userId, studentNotes.notReached(event, missed.map((r) => r.contact.name)));
    }
  })().catch((err) => console.error(`[checkin] ${event} notifications failed:`, err.message));
}

/**
 * Start a check-in. `contactIds` must belong to the user. Ends any other active check-in
 * (endReason `replaced`, contacts not told). Returns the saved check-in (contacts populated).
 */
async function startCheckin({ userId, contactIds, durationMinutes, locationLabel, coords, destination, source = 'web', sourceMessageId, reportRefusals = true }) {
  if (sourceMessageId) {
    // A retried webhook for the same WALK message gets the check-in it already started.
    const already = await Checkin.findOne({ sourceMessageId }).populate('contactsNotified');
    if (already) return already;
  }
  const ids = Array.isArray(contactIds) ? contactIds.filter(Boolean) : [];
  if (ids.length === 0) throw new CheckinError(400, 'Select at least one emergency contact before starting a check-in.');
  const minutes = Number(durationMinutes);
  if (!Number.isFinite(minutes) || minutes < MIN_MINUTES || minutes > MAX_MINUTES) {
    throw new CheckinError(400, `Duration must be between ${MIN_MINUTES} and ${MAX_MINUTES} minutes.`);
  }
  const owned = await Contact.countDocuments({ _id: { $in: ids }, userId: String(userId) });
  if (owned !== ids.length) throw new CheckinError(400, 'Those contacts are not in your emergency contacts.');

  const hasCoords = coords && Number.isFinite(Number(coords.lng)) && Number.isFinite(Number(coords.lat));
  await Checkin.updateMany(
    { userId: String(userId), status: 'active' },
    { $set: { status: 'completed', completedAt: new Date(), endReason: 'replaced' } }
  );

  const endTime = new Date(Date.now() + minutes * 60 * 1000);
  const label = typeof locationLabel === 'string' && locationLabel.trim()
    ? locationLabel.trim()
    : (destination || (hasCoords ? 'Current Location' : 'Location unavailable'));
  const checkin = await Checkin.create({
    userId: String(userId),
    locationString: label,
    ...(hasCoords ? { location: { type: 'Point', coordinates: [Number(coords.lng), Number(coords.lat)] } } : {}),
    duration: minutes,
    endTime,
    contactsNotified: ids,
    status: 'active',
    source,
    ...(destination ? { destination: String(destination).slice(0, 120) } : {}),
    ...(sourceMessageId ? { sourceMessageId } : {}),
  });

  notifyInBackground(checkin, 'started', { reportRefusals });
  return Checkin.findById(checkin._id).populate('contactsNotified');
}

async function findOwned(userId, checkinId) {
  if (!checkinId) return null;
  try {
    return await Checkin.findOne({ _id: checkinId, userId: String(userId) }).lean();
  } catch (err) {
    if (err.name === 'CastError') return null;
    throw err;
  }
}

/** The check-in a chat command acts on: the active one, else (for ARRIVED) the latest recently-expired one. */
async function currentFor(userId, { includeRecentlyExpired = false } = {}) {
  const active = await Checkin.findOne({ userId: String(userId), status: 'active' }).sort({ startTime: -1 }).lean();
  if (active || !includeRecentlyExpired) return active;
  return Checkin.findOne({
    userId: String(userId),
    status: 'expired',
    expiredAt: { $gte: new Date(Date.now() - LATE_ARRIVAL_GRACE_MS) },
  }).sort({ expiredAt: -1 }).lean();
}

/**
 * The student arrived. An active check-in completes as `arrived`; one that expired within the grace
 * period completes as `arrived_late` and its contacts get "arrived safely (late)" once — the original
 * alert is never re-sent. Older check-ins cannot be completed (409).
 * Returns `{ checkin, outcome: 'arrived' | 'arrived_late' }`.
 */
async function completeCheckin({ userId, checkinId, reportRefusals = true }) {
  const existing = checkinId ? await findOwned(userId, checkinId) : await currentFor(userId, { includeRecentlyExpired: true });
  if (!existing) throw new CheckinError(404, 'Checkin not found', 'not_found');
  const now = new Date();

  const arrived = await Checkin.findOneAndUpdate(
    { _id: existing._id, status: 'active' },
    { $set: { status: 'completed', completedAt: now, endReason: 'arrived' } },
    { new: true }
  ).lean();
  if (arrived) {
    await liveShare.stopByCheckinId(arrived._id);
    notifyInBackground(arrived, 'arrived', { reportRefusals });
    return { checkin: arrived, outcome: 'arrived' };
  }

  const late = await Checkin.findOneAndUpdate(
    { _id: existing._id, status: 'expired', expiredAt: { $gte: new Date(now.getTime() - LATE_ARRIVAL_GRACE_MS) } },
    { $set: { status: 'completed', completedAt: now, endReason: 'arrived_late' } },
    { new: true }
  ).lean();
  if (late) {
    notifyInBackground(late, 'arrived_late', { reportRefusals });
    return { checkin: late, outcome: 'arrived_late' };
  }

  const current = await Checkin.findById(existing._id).lean();
  if (current && current.status === 'completed') throw new CheckinError(409, 'This check-in has already ended.', 'already_ended');
  throw new CheckinError(409, 'This check-in expired too long ago to mark as arrived.', 'too_old');
}

/** End an active check-in without arriving. Contacts are told it was cancelled. */
async function cancelCheckin({ userId, checkinId, reportRefusals = true }) {
  const existing = checkinId ? await findOwned(userId, checkinId) : await currentFor(userId);
  if (!existing) throw new CheckinError(404, 'Checkin not found', 'not_found');
  const cancelled = await Checkin.findOneAndUpdate(
    { _id: existing._id, status: 'active' },
    { $set: { status: 'completed', completedAt: new Date(), endReason: 'cancelled' } },
    { new: true }
  ).lean();
  if (!cancelled) throw new CheckinError(409, 'Only an active check-in can be cancelled.', 'not_active');
  await liveShare.stopByCheckinId(cancelled._id);
  notifyInBackground(cancelled, 'cancelled', { reportRefusals });
  return cancelled;
}

/** Add 5–60 minutes to an active check-in; the whole check-in never runs past 240 minutes. */
async function extendCheckin({ userId, checkinId, minutes = 15 }) {
  const extra = Number(minutes);
  if (!Number.isFinite(extra) || extra < EXTEND_MIN || extra > EXTEND_MAX) {
    throw new CheckinError(400, `You can extend by ${EXTEND_MIN} to ${EXTEND_MAX} minutes at a time.`, 'bad_minutes');
  }
  const existing = checkinId ? await findOwned(userId, checkinId) : await currentFor(userId);
  if (!existing) throw new CheckinError(404, 'Checkin not found', 'not_found');
  if (existing.status !== 'active') throw new CheckinError(409, 'Only an active check-in can be extended.', 'not_active');

  const newEnd = new Date(new Date(existing.endTime).getTime() + extra * 60 * 1000);
  const totalMinutes = (newEnd.getTime() - new Date(existing.startTime).getTime()) / 60000;
  if (totalMinutes > MAX_MINUTES) {
    throw new CheckinError(400, `A check-in can last at most ${MAX_MINUTES} minutes in total.`, 'too_long');
  }
  const extended = await Checkin.findOneAndUpdate(
    { _id: existing._id, status: 'active' },
    { $set: { endTime: newEnd, reminderSent: false } },
    { new: true }
  ).lean();
  if (!extended) throw new CheckinError(409, 'Only an active check-in can be extended.', 'not_active');
  await liveShare.extendByCheckinId(extended._id, newEnd);
  return extended;
}

// At expiry: WhatsApp "not arrived" to linked, opted-in contacts, on top of the watcher's SMS and email,
// and a note to the student. Registered once when this module loads.
checkinWatcher.onExpired(async (checkin) => {
  const contacts = await contactsOf(checkin);
  if (contacts.length) {
    await notifier.notifyContacts({ checkin, contacts, event: 'not_arrived', vars: await varsFor(checkin) });
  }
  await notifier.tellStudent(checkin.userId, studentNotes.expired(placeOf(checkin)));
});

module.exports = {
  CheckinError,
  EXTEND_MAX,
  EXTEND_MIN,
  LATE_ARRIVAL_GRACE_MS,
  MAX_MINUTES,
  MIN_MINUTES,
  cancelCheckin,
  completeCheckin,
  currentFor,
  deadlineLabel,
  extendCheckin,
  placeOf,
  startCheckin,
};
