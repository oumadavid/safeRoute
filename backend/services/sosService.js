/**
 * SOS on WhatsApp. The SOS route sends SMS and email exactly as before; this adds the WhatsApp
 * alert to linked, opted-in contacts, separately and in the background, so neither the API response
 * nor SMS/email ever waits on WhatsApp or depends on it succeeding.
 */
const Contact = require('../models/Contact');
const User = require('../models/User');
const liveShare = require('./liveShareService');
const notifier = require('./checkinNotifier');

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

module.exports = {
  alertOnWhatsApp,
  contactsOf,
  mapLinkFor,
  studentName,
};
