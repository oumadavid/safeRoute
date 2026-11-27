/**
 * SOS: opening one (the app's SOS button, or NEED HELP in a welfare check), alerting contacts, and
 * closing it.
 *
 * Alerts: SMS and email to every contact, and WhatsApp to linked, opted-in contacts, separately and
 * in the background, so neither the API response nor SMS/email ever waits on WhatsApp or depends on
 * it succeeding.
 */
const Contact = require('../models/Contact');
const EmergencyIncident = require('../models/EmergencyIncident');
const LiveShare = require('../models/LiveShare');
const SosNotification = require('../models/SosNotification');
const User = require('../models/User');
const config = require('../config/welfareCheck');
const emailService = require('./emailService');
const liveShare = require('./liveShareService');
const notificationService = require('./notificationService');
const notifier = require('./checkinNotifier');
const smsService = require('./smsService');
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
 * Close an active SOS. Only the student (CLOSE SOS on WhatsApp, or the web button) or an admin can do this;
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

/** Normalise a WhatsApp command: curly apostrophes (phone keyboards), case, spaces, end punctuation. */
function commandText(text) {
  return String(text || '')
    .replace(/[‘’ʼ`´]/g, "'")
    .trim().toUpperCase().replace(/[.!]+$/, '').replace(/\s+/g, ' ');
}

/**
 * CLOSE SOS from the student's linked WhatsApp: close every SOS they still have open. SAFE does not
 * close an SOS (it answers a welfare check); closing is always this explicit command, the app's
 * "I'm safe" button, or an admin. Returns { body } or null.
 */
async function handleCloseSosCommand({ identity, text }) {
  if (!/^CLOSE( MY)? SOS$/.test(commandText(text))) return null;
  if (!identity || !identity.userId) return { body: sosNotes.safeNotYours };
  const closed = await resolveAllForStudent(identity.userId);
  return { body: closed.length ? sosNotes.safeConfirmed : sosNotes.noActiveSos };
}

const displayName = (user) => {
  const full = `${(user && user.firstName) || ''} ${(user && user.lastName) || ''}`.trim();
  return full || (user && (user.username || user.email)) || 'A SafeRoute user';
};

/** SMS and email to every SOS contact (unchanged from the SOS route). Never throws. */
async function notifyEmergencyContacts(incident, user, liveSharePayload) {
  const result = { sms: 0, email: 0, failed: 0, liveShare: liveSharePayload || null };
  try {
    const { emergencyContacts, userId, location } = incident;
    const hasCoords = Array.isArray(location?.coordinates) && location.coordinates.length >= 2;
    const includeLocation = user?.appSettings?.emergencyLocationSharing !== false;
    let mapsUrl = '';
    let expiresLabel = '';

    if (liveSharePayload?.token) {
      mapsUrl = liveShare.liveUrl(liveSharePayload.token);
      expiresLabel = liveSharePayload.expiresAt
        ? new Date(liveSharePayload.expiresAt).toLocaleString()
        : '';
    } else if (hasCoords && includeLocation) {
      mapsUrl = `https://maps.google.com/?q=${location.coordinates[1]},${location.coordinates[0]}`;
    }

    const userName = displayName(userId);

    await Promise.allSettled(
      (emergencyContacts || []).map(async (contact) => {
        let reached = false;
        const jobs = [];
        if (contact.phone) {
          jobs.push(
            smsService.sendEmergencySMS(contact.phone, userName, mapsUrl)
              .then(() => { result.sms += 1; reached = true; })
              .catch((err) => console.error(`SOS SMS failed for ${contact.name}:`, err.message))
          );
        }
        if (contact.email) {
          jobs.push(
            emailService.sendEmergencySOSEmail(
              contact.email,
              contact.name || 'there',
              userName,
              mapsUrl,
              { live: Boolean(mapsUrl && liveSharePayload), expiresAt: expiresLabel }
            )
              .then(() => { result.email += 1; reached = true; })
              .catch((err) => console.error(`SOS email failed for ${contact.name}:`, err.message))
          );
        }
        await Promise.allSettled(jobs);
        if (!reached) result.failed += 1;
      })
    );

    await EmergencyIncident.findByIdAndUpdate(incident._id, {
      'notificationsSent.sms': result.sms > 0,
      'notificationsSent.email': result.email > 0,
    });

    return result;
  } catch (error) {
    console.error('Error in emergency notification system:', error);
    return result;
  }
}

/**
 * Open an SOS for `user` (a User document). The one path for the app's SOS button and a welfare
 * check's NEED HELP. `location` { lat, lng } is optional; a pin is never invented.
 * Returns { incident, liveSharePayload, locationShared, startAlerts }. The caller runs startAlerts()
 * (SMS and email, and WhatsApp separately) when it is ready, e.g. after answering the HTTP request.
 */
async function triggerSos({ user, location, locationDescription, additionalInfo, contactIds }) {
  const userId = user._id || user.id;
  const hasCoords = Boolean(location
    && location.lat != null && location.lng != null
    && Number.isFinite(Number(location.lat))
    && Number.isFinite(Number(location.lng)));
  const geoLocation = hasCoords
    ? { type: 'Point', coordinates: [Number(location.lng), Number(location.lat)] }
    : undefined;

  let contactsToNotify = contactIds;
  if (!contactsToNotify || contactsToNotify.length === 0) {
    const userContacts = await Contact.find({ userId: String(userId) });
    contactsToNotify = userContacts.map((contact) => contact._id);
  }

  const saved = await new EmergencyIncident({
    userId,
    ...(geoLocation ? { location: geoLocation } : {}),
    locationDescription: hasCoords ? locationDescription : (locationDescription || 'Location unavailable'),
    additionalInfo,
    emergencyContacts: contactsToNotify,
    status: 'active',
  }).save();

  const incident = await EmergencyIncident.findById(saved._id)
    .populate('emergencyContacts', 'name phone email relationship')
    .populate('userId', 'firstName lastName username email phone');

  let liveSharePayload = null;
  if (hasCoords) {
    try {
      const session = await liveShare.startSession({
        user,
        kind: 'sos',
        durationMinutes: liveShare.DEFAULT_MINUTES.sos,
        includeLocation: user.appSettings?.emergencyLocationSharing !== false,
        coords: { lat: Number(location.lat), lng: Number(location.lng) },
        contactIds: (incident.emergencyContacts || []).map((c) => c._id).filter(Boolean),
        incidentId: incident._id,
      });
      const emails = (incident.emergencyContacts || []).map((c) => c.email).filter(Boolean);
      await liveShare.addMatchingAppUsers(session, emails);
      liveSharePayload = liveShare.toOwner(session);
      incident._liveUrl = liveShare.liveUrl(session.token);
      incident._liveExpires = session.expiresAt;
    } catch (err) {
      console.error('SOS live share failed:', err.message);
    }
  }

  const startAlerts = () => {
    notifyEmergencyContacts(incident, user, liveSharePayload).catch((err) => console.error('SOS notify error:', err));
    // WhatsApp to linked, opted-in contacts, separately: SMS and email above never wait on it.
    alertOnWhatsApp(incident, user, liveSharePayload);
  };

  return { incident, liveSharePayload, locationShared: Boolean(hasCoords && liveSharePayload), startAlerts };
}

/**
 * A recent location for the student, or null: the latest point of an active live share, or the
 * app's last location ping, if either is newer than `maxAgeMs` (default FRESH_LOCATION_MS).
 * Returns { lat, lng, source: 'live_share' | 'app_ping' }. Never invented.
 */
async function freshLocationFor(userId, now = new Date(), maxAgeMs = config.FRESH_LOCATION_MS) {
  const since = new Date(now.getTime() - maxAgeMs);
  const share = await LiveShare.findOne({
    userId, status: 'active', expiresAt: { $gt: now }, includeLocation: { $ne: false }, 'lastLocation.updatedAt': { $gte: since },
  }).sort({ 'lastLocation.updatedAt': -1 }).select('lastLocation').lean();
  if (share && share.lastLocation && Number.isFinite(share.lastLocation.lat) && Number.isFinite(share.lastLocation.lng)) {
    return { lat: share.lastLocation.lat, lng: share.lastLocation.lng, source: 'live_share' };
  }
  const user = await User.findById(userId).select('lastKnownLocation lastKnownLocationAt').lean();
  const coords = user && user.lastKnownLocation && user.lastKnownLocation.coordinates;
  if (Array.isArray(coords) && coords.length >= 2 && user.lastKnownLocationAt && user.lastKnownLocationAt >= since) {
    return { lat: coords[1], lng: coords[0], source: 'app_ping' };
  }
  return null;
}

const SOS_LOCK_MS = 15 * 1000;

/**
 * Open an SOS unless one is already open: the duplicate protection for NEED HELP. A short lock on
 * the user makes two simultaneous NEED HELPs (WhatsApp and the app) open one SOS, not two.
 * `location` is used when given (the app); otherwise a recent location if there is one.
 * Returns { opened, incident, live }.
 */
async function openSosIfNone({ userId, location, additionalInfo, now = new Date() }) {
  const existing = await activeSosFor(userId);
  if (existing) return { opened: false, incident: existing, live: false };

  const locked = await User.findOneAndUpdate(
    { _id: userId, $or: [{ sosLockUntil: { $exists: false } }, { sosLockUntil: null }, { sosLockUntil: { $lt: now } }] },
    { $set: { sosLockUntil: new Date(now.getTime() + SOS_LOCK_MS) } },
    { new: true }
  ).select('-password');
  if (!locked) return { opened: false, incident: await activeSosFor(userId), live: false };
  try {
    const again = await activeSosFor(userId);
    if (again) return { opened: false, incident: again, live: false };
    const coords = location || await freshLocationFor(userId, now);
    const { incident, liveSharePayload, startAlerts } = await triggerSos({
      user: locked,
      location: coords,
      locationDescription: coords ? 'Last known location' : 'Location unavailable',
      additionalInfo,
    });
    startAlerts();
    return { opened: true, incident, live: Boolean(liveSharePayload) };
  } finally {
    await User.updateOne({ _id: userId }, { $unset: { sosLockUntil: 1 } }).catch(() => {});
  }
}

module.exports = {
  activeSosFor,
  alertOnWhatsApp,
  commandText,
  contactsOf,
  freshLocationFor,
  handleCloseSosCommand,
  mapLinkFor,
  notifyEmergencyContacts,
  openSosIfNone,
  resolveAllForStudent,
  resolveSos,
  studentName,
  triggerSos,
};
