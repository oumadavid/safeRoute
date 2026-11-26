/**
 * What a recorded contact reply does.
 *
 *   ON MY WAY  → saved on the check-in / SOS; the student is told.
 *   REACHED    → missed check-in: marked handled (atomically, first REACHED only).
 *                SOS: recorded as "contact reached" — the SOS stays OPEN until the student confirms
 *                they are safe or an admin closes it. Admins are told.
 *                The other contacts are told "<name> says they have reached <student>" (attributed,
 *                never a claim that the student is safe).
 *   SECURITY   → the contact gets the campus security number, or, when none is configured, 999 and
 *                112 — never a placeholder number. Admins are told.
 * The student always gets an inbox notification (`contact_reply`, not behind a switch) and, inside
 * their 24-hour window, a WhatsApp note.
 *
 * Anything that escalates later must check isResolved, not handled.
 */
const Checkin = require('../models/Checkin');
const Contact = require('../models/Contact');
const EmergencyIncident = require('../models/EmergencyIncident');
const User = require('../models/User');
const notificationService = require('./notificationService');
const notifier = require('./checkinNotifier');
const { onReply } = require('./contactReplies');
const { contactReplyNotes } = require('./whatsappWording');

async function studentName(userId) {
  const user = await User.findById(userId).select('firstName lastName').lean();
  return user ? { full: `${user.firstName} ${user.lastName}`.trim(), first: user.firstName } : { full: 'the student', first: 'the student' };
}

/** True when the check-in or SOS is over: escalations must check this, not "handled"/"contact reached". */
function isResolved(targetType, target) {
  if (!target) return true;
  if (targetType === 'checkin') return target.status === 'completed';
  return target.status === 'resolved' || target.status === 'cancelled';
}

async function updateCheckin(record) {
  const latest = { contactId: record.contactId, contactName: record.contactName, response: record.response, at: record.at };
  await Checkin.updateOne(
    { _id: record.targetId, $or: [{ 'latestResponse.at': { $exists: false } }, { 'latestResponse.at': { $lte: record.at } }] },
    { $set: { latestResponse: latest } }
  );
  if (record.response !== 'reached') return { first: false };
  // Only the first REACHED marks it handled; a second one is still recorded in ContactResponse.
  const handled = await Checkin.findOneAndUpdate(
    { _id: record.targetId, handledAt: { $exists: false } },
    { $set: { handledAt: record.at, handledByContactId: record.contactId, handledByName: record.contactName } },
    { new: true }
  ).lean();
  return { first: Boolean(handled) };
}

async function updateSos(record) {
  await EmergencyIncident.updateOne(
    { _id: record.targetId },
    { $push: { respondedBy: {
      contactId: record.contactId, contactName: record.contactName, response: record.response, respondedAt: record.at, role: 'contact',
    } } }
  );
  if (record.response !== 'reached') return { first: false };
  // "Contact reached" is recorded once; the SOS status is not changed.
  const reached = await EmergencyIncident.findOneAndUpdate(
    { _id: record.targetId, contactReachedAt: { $exists: false } },
    { $set: { contactReachedAt: record.at, contactReachedByContactId: record.contactId, contactReachedByName: record.contactName } },
    { new: true }
  ).lean();
  return { first: Boolean(reached) };
}

async function notifyAdmins({ title, message, relatedId }) {
  const admins = await User.find({ role: 'admin', isActive: { $ne: false } }).select('_id isActive notificationSettings').lean();
  await Promise.allSettled(admins.map((admin) => notificationService.notifyUser({
    userId: admin._id, type: 'contact_reply', title, message, relatedId, actionUrl: '/admin', prefsUser: admin,
  })));
}

/** The other contacts on the check-in / SOS, told on WhatsApp that this contact says they reached the student. */
async function tellOtherContacts(record, target, names) {
  const ids = (record.targetType === 'checkin' ? target.contactsNotified : target.emergencyContacts) || [];
  const others = await Contact.find({ _id: { $in: ids.filter((id) => String(id) !== String(record.contactId)) } }).lean();
  if (!others.length) return;
  const vars = { responderName: record.contactName || 'A contact', studentName: names.full };
  if (record.targetType === 'checkin') {
    await notifier.notifyContacts({ checkin: target, contacts: others, event: 'contact_reached', vars });
  } else {
    await notifier.notifySosContacts({ incident: target, contacts: others, event: 'contact_reached', vars });
  }
}

function securityReply() {
  const number = String(process.env.CAMPUS_SECURITY_PHONE || '').trim();
  return number ? contactReplyNotes.securityNumber(number) : contactReplyNotes.securityNotConfigured;
}

onReply(async (record) => {
  const { first } = record.targetType === 'checkin' ? await updateCheckin(record) : await updateSos(record);
  const target = record.targetType === 'checkin'
    ? await Checkin.findById(record.targetId).lean()
    : await EmergencyIncident.findById(record.targetId).lean();
  const names = await studentName(record.userId);
  const note = contactReplyNotes.toStudent(record.contactName || 'A contact', record.response, record.targetType);

  // The student: inbox (always on) and, inside their window, WhatsApp. Never blocks the reply.
  notificationService.notifyUser({
    userId: record.userId,
    type: 'contact_reply',
    title: contactReplyNotes.studentTitle,
    message: note,
    relatedId: record.targetId,
    actionUrl: record.targetType === 'checkin' ? '/safe-checkin' : '/dashboard',
  }).catch((err) => console.error('[contact-reply] inbox failed:', err.message));
  notifier.tellStudent(record.userId, note).catch(() => {});

  // Admins: security requests, and a contact reaching a student who pressed SOS.
  if (record.response === 'call_security' || (record.targetType === 'sos' && record.response === 'reached')) {
    notifyAdmins({
      title: contactReplyNotes.adminTitle(record.response),
      message: contactReplyNotes.toAdmin(record.contactName || 'A contact', names.full, record.response, record.targetType),
      relatedId: record.targetId,
    }).catch((err) => console.error('[contact-reply] admin notify failed:', err.message));
  }

  // The other contacts hear, once, that this contact says they reached the student.
  if (record.response === 'reached' && first && target) {
    tellOtherContacts(record, target, names).catch((err) => console.error('[contact-reply] tell contacts failed:', err.message));
  }

  if (record.response === 'call_security') return { body: securityReply() };
  return null;
});

module.exports = {
  isResolved,
  securityReply,
};
