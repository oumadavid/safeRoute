/**
 * What a recorded contact reply does.
 *
 *   ON MY WAY  → saved on the check-in / SOS; the student is told.
 *   REACHED    → missed check-in: marked handled (atomically, first REACHED only).
 *                Welfare check (after it escalated): recorded as 'contact reached'; the check stays
 *                unanswered until the student answers it.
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
const WelfareCheck = require('../models/WelfareCheck');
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
  // A welfare check is resolved only by the student's answer, never by a contact.
  if (targetType === 'welfare') return target.status === 'answered' || target.status === 'answered_late';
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

async function updateWelfare(record) {
  await WelfareCheck.updateOne(
    { _id: record.targetId },
    { $push: { respondedBy: { contactId: record.contactId, contactName: record.contactName, response: record.response, respondedAt: record.at } } }
  );
  if (record.response !== 'reached') return { first: false };
  // Recorded once; the check's status is not changed (only the student can answer it).
  const reached = await WelfareCheck.findOneAndUpdate(
    { _id: record.targetId, contactReachedAt: { $exists: false } },
    { $set: { contactReachedAt: record.at, contactReachedByContactId: record.contactId, contactReachedByName: record.contactName } },
    { new: true }
  ).lean();
  return { first: Boolean(reached) };
}

const UPDATE = { checkin: updateCheckin, sos: updateSos, welfare: updateWelfare };
const MODEL = { checkin: Checkin, sos: EmergencyIncident, welfare: WelfareCheck };

/** The contacts already told about this target. */
function toldContactIds(targetType, target) {
  if (targetType === 'checkin') return target.contactsNotified || [];
  if (targetType === 'welfare') return [target.requesterContactId, ...(target.escalatedContactIds || [])];
  return target.emergencyContacts || [];
}

async function notifyAdmins({ title, message, relatedId }) {
  const admins = await User.find({ role: 'admin', isActive: { $ne: false } }).select('_id isActive notificationSettings').lean();
  await Promise.allSettled(admins.map((admin) => notificationService.notifyUser({
    userId: admin._id, type: 'contact_reply', title, message, relatedId, actionUrl: '/admin', prefsUser: admin,
  })));
}

/** The other contacts on the check-in / SOS, told on WhatsApp that this contact says they reached the student. */
async function tellOtherContacts(record, target, names) {
  const ids = toldContactIds(record.targetType, target);
  const others = await Contact.find({ _id: { $in: ids.filter((id) => String(id) !== String(record.contactId)) } }).lean();
  if (!others.length) return;
  const vars = { responderName: record.contactName || 'A contact', studentName: names.full };
  if (record.targetType === 'checkin') {
    await notifier.notifyContacts({ checkin: target, contacts: others, event: 'contact_reached', vars });
  } else if (record.targetType === 'welfare') {
    await notifier.notifyWelfareContacts({ check: target, contacts: others, event: 'contact_reached', vars });
  } else {
    await notifier.notifySosContacts({ incident: target, contacts: others, event: 'contact_reached', vars });
  }
}

function securityReply() {
  const number = String(process.env.CAMPUS_SECURITY_PHONE || '').trim();
  return number ? contactReplyNotes.securityNumber(number) : contactReplyNotes.securityNotConfigured;
}

onReply(async (record) => {
  const { first } = await UPDATE[record.targetType](record);
  const target = await MODEL[record.targetType].findById(record.targetId).lean();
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

  // Admins: security requests, and a contact reaching a student after an SOS or an unanswered welfare check.
  if (record.response === 'call_security' || (record.targetType !== 'checkin' && record.response === 'reached')) {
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
