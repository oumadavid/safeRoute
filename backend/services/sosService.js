/**
 * SOS on WhatsApp. The SOS route sends SMS and email exactly as before; this adds the WhatsApp
 * alert to linked, opted-in contacts, separately and in the background, so neither the API response
 * nor SMS/email ever waits on WhatsApp or depends on it succeeding.
 */
const Contact = require('../models/Contact');
const EmergencyIncident = require('../models/EmergencyIncident');
const SosNotification = require('../models/SosNotification');
const User = require('../models/User');
const liveShare = require('./liveShareService');
const notificationService = require('./notificationService');
const notifier = require('./checkinNotifier');
const { sosNotes } = require('./whatsappWording');

async function studentName(userId) {
  const id = userId && userId._id ? userId._id : userId;
  const user = await User.findById(id).select('firstName lastName').lean();
  return user ? `${user.firstName} ${user.lastName}`.trim() : 'A SafeRoute user';
}

/** The same link the SOS SMS uses: the live map when sharing, otherwise a map pin, otherwise none. */
function mapLinkFor(incident, user, liveSharePayload) {
  if (liveSharePayload && liveSharePayload.token) return liveShare.liveUrl(liveSharePayload.token);
  const coords = incident.location && incident.location.coordinates;
  const includeLocation = !user || !user.appSettings || user.appSettings.emergencyLocationSharing !== false;
  if (Array.isArray(coords) && coords.length >= 2 && includeLocation) {
    return `https://maps.google.com/?q=${coords[1]},${coords[0]}`;
  }
  return '';
}

/** Contacts of an SOS with their WhatsApp link (the SOS route populates only name/phone/email). */
async function contactsOf(incident) {
  const ids = (incident.emergencyContacts || []).map((c) => (c && c._id ? c._id : c));
  return Contact.find({ _id: { $in: ids } }).lean();
}

/** Start the WhatsApp SOS alert in the background. Never throws; never awaited by the route. */
function alertOnWhatsApp(incident, user, liveSharePayload) {
  (async () => {
    const contacts = await contactsOf(incident);
    if (!contacts.length) return;
    await notifier.notifySosContacts({
      incident: { _id: incident._id, userId: incident.userId && incident.userId._id ? incident.userId._id : incident.userId },
      contacts,
      event: 'sos',
      vars: { studentName: await studentName(incident.userId), mapLink: mapLinkFor(incident, user, liveSharePayload) },
    });
  })().catch((err) => console.error('[sos] WhatsApp alert failed:', err.message));
}

/**
 * Close an active SOS. Only the student (SAFE on WhatsApp, or the web button) or an admin can do this;
 * a contact's REACHED never does. One atomic update active → resolved, so it applies once.
 * When the student closes it, the contacts who received the SOS on WhatsApp are told they say they are
 * safe; when an admin closes it, the student is told in the app.
 * Returns the resolved incident, or null if it was not active (or not theirs).
 */
async function resolveSos({ incidentId, userId, by, adminId }) {
  const filter = { _id: incidentId, status: 'active' };
  if (by === 'student') filter.userId = userId;
  let resolved;
  try {
    resolved = await EmergencyIncident.findOneAndUpdate(
      filter,
      { $set: { status: 'resolved', resolvedAt: new Date(), resolvedBy: by, ...(adminId ? { resolvedByAdminId: adminId } : {}) } },
      { new: true }
    ).lean();
  } catch (err) {
    if (err.name === 'CastError') return null;
    throw err;
  }
  if (!resolved) return null;

  (async () => {
    if (by === 'student') {
      const received = await SosNotification.find({ incidentId: resolved._id, event: 'sos', status: { $in: ['sent', 'delivered', 'read'] } })
        .select('contactId').lean();
      const contacts = await Contact.find({ _id: { $in: received.map((r) => r.contactId) } }).lean();
      if (contacts.length) {
        await notifier.notifySosContacts({ incident: resolved, contacts, event: 'safe', vars: { studentName: await studentName(resolved.userId) } });
      }
    } else {
      await notificationService.notifyUser({
        userId: resolved.userId,
        type: 'contact_reply',
        title: sosNotes.closedByAdminTitle,
        message: sosNotes.closedByAdmin,
        relatedId: resolved._id,
        actionUrl: '/dashboard',
      });
    }
  })().catch((err) => console.error('[sos] resolve notifications failed:', err.message));

  return resolved;
}

/** The student's most recent active SOS, if any. */
async function activeSosFor(userId) {
  return EmergencyIncident.findOne({ userId, status: 'active' }).sort({ triggeredAt: -1 }).lean();
}

/**
 * The student saying they are safe closes every SOS they still have open, not just the newest:
 * an older one left open would otherwise keep the app showing "SOS open".
 */
async function resolveAllForStudent(userId) {
  const open = await EmergencyIncident.find({ userId, status: 'active' }).select('_id').lean();
  const closed = await Promise.all(open.map((i) => resolveSos({ incidentId: i._id, userId, by: 'student' })));
  return closed.filter(Boolean);
}

/** SAFE / I'M SAFE from the student's linked WhatsApp: close their open SOS. Returns { body } or null. */
async function handleSafeCommand({ identity, text }) {
  const upper = String(text || '')
    .replace(/[‘’ʼ`´]/g, "'") // phone keyboards send a curly apostrophe in I’m
    .trim().toUpperCase().replace(/[.!]+$/, '').replace(/\s+/g, ' ');
  if (!/^(SAFE|I'?M SAFE|I AM SAFE)$/.test(upper)) return null;
  if (!identity || !identity.userId || (identity.optIn && identity.optIn.status === 'opted_out')) return { body: sosNotes.safeNotYours };
  const closed = await resolveAllForStudent(identity.userId);
  return { body: closed.length ? sosNotes.safeConfirmed : sosNotes.noActiveSos };
}

module.exports = {
  activeSosFor,
  alertOnWhatsApp,
  contactsOf,
  handleSafeCommand,
  mapLinkFor,
  resolveAllForStudent,
  resolveSos,
  studentName,
};
