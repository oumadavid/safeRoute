/**
 * The student's side of a welfare check (Sprint 5).
 *
 * Asking: the student is always asked in the app (inbox and push, `welfare_check`, not behind a switch),
 * and also on WhatsApp when their WhatsApp is linked and opted in: a free-form message inside their
 * 24-hour window, or the approved `welfare_question` template when one is configured. The app is used
 * even when they are not opted in to WhatsApp, so a check never silently asks nobody. The requester is
 * told the same thing either way and never learns the student's WhatsApp status.
 */
const WelfareCheck = require('../models/WelfareCheck');
const WhatsAppIdentity = require('../models/WhatsAppIdentity');
const notificationService = require('./notificationService');
const { sendWhatsApp } = require('./whatsappOutbound');
const { getProvider } = require('./whatsappService');
const { templateConfig } = require('./whatsappTemplates');
const { onCheckStarted } = require('./welfareCheck');
const { welfare: wording } = require('./whatsappWording');

async function askOnWhatsApp(check) {
  // Claim the question once, so a retry never asks twice.
  const claimed = await WelfareCheck.updateOne(
    { _id: check._id, 'question.status': { $exists: false } },
    { $set: { 'question.status': 'pending' } }
  );
  if (!claimed.modifiedCount) return;

  const identity = await WhatsAppIdentity.findOne({ userId: check.userId }).lean();
  let result;
  if (!identity) {
    result = { status: 'refused', reason: 'not_linked' };
  } else {
    const requesterName = check.requesterName || 'One of your contacts';
    result = await sendWhatsApp(templateConfig('welfare_question', getProvider())
      ? { identity, kind: 'template', templateKey: 'welfare_question', variables: { contactName: requesterName } }
      : { identity, kind: 'message', body: wording.question(requesterName) });
  }
  await WelfareCheck.updateOne(
    { _id: check._id },
    { $set: { 'question.status': result.status, 'question.reason': result.reason || result.error || undefined } }
  );
}

/** Ask the student, in the app and (when allowed) on WhatsApp. Never throws. */
async function askStudent(check) {
  const requesterName = check.requesterName || 'One of your contacts';
  await Promise.allSettled([
    notificationService.notifyUser({
      userId: check.userId,
      type: 'welfare_check',
      title: wording.appTitle,
      message: wording.appMessage(requesterName),
      relatedId: check._id,
      actionUrl: '/dashboard',
    }).catch((err) => console.error('[welfare] in-app question failed:', err.message)),
    askOnWhatsApp(check).catch(async (err) => {
      console.error('[welfare] WhatsApp question failed:', err.message);
      await WelfareCheck.updateOne({ _id: check._id, 'question.status': 'pending' }, { $set: { 'question.status': 'failed', 'question.reason': String(err.message).slice(0, 300) } }).catch(() => {});
    }),
  ]);
}

onCheckStarted(askStudent);

module.exports = {
  askStudent,
};
