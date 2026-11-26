/**
 * The welfare-check timeout (Sprint 5). Run by the check-in watcher every 60 seconds, so a check
 * escalates 5 to 6 minutes after it starts.
 *
 * A check escalates only if the student has not answered: the claim is one atomic update
 * pending → escalated, which an answer (pending → answered) can beat but never share. A contact's
 * REACHED never stops an escalation or answers a check; only the student can (isResolved, not handled).
 * There is no automatic SOS on silence.
 *
 * On escalation:
 *   the requester        "no reply from <student> within 5 minutes" (and can reply ON MY WAY, REACHED, SECURITY)
 *   the other contacts   linked on WhatsApp: "<requester> checked on <student> and got no reply"
 *   admins               an inbox note
 *   the student          an inbox note that their contacts were told, and that they can still answer
 * The contacts told are stored on the check in the same update, so a late answer reaches exactly them.
 */
const Contact = require('../models/Contact');
const User = require('../models/User');
const WelfareCheck = require('../models/WelfareCheck');
const config = require('../config/welfareCheck');
const notificationService = require('./notificationService');
const notifier = require('./checkinNotifier');
const { welfare: wording } = require('./whatsappWording');

const minutes = () => Math.round(config.TIMEOUT_MS / 60000);

async function notifyAdmins({ title, message, relatedId }) {
  const admins = await User.find({ role: 'admin', isActive: { $ne: false } }).select('_id isActive notificationSettings').lean();
  await Promise.allSettled(admins.map((admin) => notificationService.notifyUser({
    userId: admin._id, type: 'welfare_check', title, message, relatedId, actionUrl: '/admin', prefsUser: admin,
  })));
}

async function tellNoReply(check) {
  const user = await User.findById(check.userId).select('firstName lastName').lean();
  const studentName = user ? `${user.firstName} ${user.lastName}`.trim() : 'the student';
  const requesterName = check.requesterName || 'A contact';
  const [requester, others] = await Promise.all([
    Contact.find({ _id: check.requesterContactId }).lean(),
    Contact.find({ _id: { $in: check.escalatedContactIds || [] } }).lean(),
  ]);

  await Promise.allSettled([
    requester.length && notifier.notifyWelfareContacts({ check, contacts: requester, event: 'welfare_no_reply', vars: { studentName, minutes: minutes() } }),
    others.length && notifier.notifyWelfareContacts({ check, contacts: others, event: 'welfare_escalation', vars: { requesterName, studentName, minutes: minutes() } }),
    notifyAdmins({ title: wording.adminNoReplyTitle, message: wording.adminNoReply(requesterName, studentName, minutes()), relatedId: check._id }),
    notificationService.notifyUser({
      userId: check.userId,
      type: 'welfare_check',
      title: wording.noReplyAppTitle,
      message: wording.noReplyAppMessage(requesterName),
      relatedId: check._id,
      actionUrl: '/dashboard',
    }),
  ]);
}

/** Escalate every check whose time is up and that the student has not answered. Returns how many. */
async function escalateDue(now = new Date()) {
  const due = await WelfareCheck.find({ status: 'pending', expiresAt: { $lte: now } })
    .select('_id userId requesterContactId').limit(100).lean();
  let count = 0;
  for (const candidate of due) {
    // The student's other contacts linked on WhatsApp, decided before the claim and stored with it.
    const others = await Contact.find({
      userId: String(candidate.userId),
      _id: { $ne: candidate.requesterContactId },
      whatsAppIdentityId: { $exists: true, $ne: null },
    }).select('_id').lean();
    const check = await WelfareCheck.findOneAndUpdate(
      { _id: candidate._id, status: 'pending' },
      { $set: { status: 'escalated', escalatedAt: now, escalatedContactIds: others.map((o) => o._id) } },
      { new: true }
    ).lean();
    if (!check) continue; // answered in time, or another watcher claimed it
    count += 1;
    await tellNoReply(check).catch((err) => console.error('[welfare] escalation messages failed:', err.message));
  }
  return count;
}

module.exports = {
  escalateDue,
};
