/**
 * The check-in watcher: the 10-minute reminder and the expiry alert. server.js runs runOnce every
 * 60 seconds; tests call it directly.
 *
 * Each check-in is claimed with one atomic update before anything is sent (reminderSent false → true,
 * status active → expired), so two runs, or two API instances, cannot send the same alert twice.
 */
const Checkin = require('../models/Checkin');
const User = require('../models/User');
const emailService = require('./emailService');
const smsService = require('./smsService');
const liveShareService = require('./liveShareService');
const notificationService = require('./notificationService');

/** Expiry hooks run after the SMS/email alert for one claimed check-in (Sprint 3 adds WhatsApp). */
const expiryHooks = [];
function onExpired(hook) {
  expiryHooks.push(hook);
}

async function sendReminders(now) {
  const reminderWindow = new Date(now.getTime() + 10 * 60 * 1000);
  const due = await Checkin.find({
    status: 'active',
    reminderSent: { $ne: true },
    endTime: { $gt: now, $lte: reminderWindow },
  }).select('_id').lean();

  await Promise.allSettled(due.map(async ({ _id }) => {
    const claimed = await Checkin.findOneAndUpdate(
      { _id, status: 'active', reminderSent: { $ne: true } },
      { $set: { reminderSent: true } },
      { new: true }
    ).lean();
    if (!claimed) return;
    await notificationService.notifyUser({
      userId: claimed.userId,
      type: 'checkin_reminder',
      title: 'Check-in ending soon',
      message: 'Tap to confirm you are safe, or extend your check-in before contacts are alerted.',
      relatedId: claimed._id,
      actionUrl: '/safe-checkin',
      pushTag: `checkin-reminder-${claimed._id}`,
    });
  }));
}

/** SMS and email to every contact on the check-in, exactly as before Sprint 3. Never waits on WhatsApp. */
function alertBySmsAndEmail(checkin, userName) {
  for (const contact of checkin.contactsNotified || []) {
    if (contact.phone) {
      smsService.sendCheckinExpiredSMS(contact.phone, userName, checkin.locationString)
        .catch((err) => console.error('[checkin-expiry] SMS error:', err.message));
    }
    if (contact.email) {
      emailService.sendCheckinExpiredAlert(contact.email, contact.name, userName, checkin.locationString)
        .catch((err) => console.error('[checkin-expiry] email error:', err.message));
    }
  }
}

async function expireCheckins(now) {
  const due = await Checkin.find({ status: 'active', endTime: { $lte: now } }).select('_id').lean();

  await Promise.allSettled(due.map(async ({ _id }) => {
    const claimed = await Checkin.findOneAndUpdate(
      { _id, status: 'active', endTime: { $lte: now } },
      { $set: { status: 'expired', expiredAt: now } },
      { new: true }
    ).populate('contactsNotified').lean();
    if (!claimed) return; // another run or instance has it

    const user = await User.findById(claimed.userId).select('firstName lastName').lean();
    const userName = user ? `${user.firstName} ${user.lastName}`.trim() : 'A SafeRoute user';

    await liveShareService.stopByCheckinId(claimed._id);
    await notificationService.notifyUser({
      userId: claimed.userId,
      type: 'checkin_expired',
      title: 'Check-in time expired',
      message: 'Your safety check-in ended. We are alerting your emergency contacts now.',
      relatedId: claimed._id,
      actionUrl: '/safe-checkin',
      pushTag: `checkin-expired-${claimed._id}`,
    });

    alertBySmsAndEmail(claimed, userName);

    for (const hook of expiryHooks) {
      try {
        await hook(claimed, { userName, now });
      } catch (err) {
        console.error('[checkin-expiry] hook error:', err.message);
      }
    }
  }));
}

/** One pass of the watcher. Never throws. */
async function runOnce(now = new Date()) {
  try {
    await sendReminders(now);
    await expireCheckins(now);
  } catch (err) {
    console.error('[checkin-expiry] watcher error:', err.message);
  }
  try {
    // WhatsApp incident reports past their 5-minute cancel window: alert nearby users once.
    await require('./incidentReports').alertNearbyDue(now);
  } catch (err) {
    console.error('[incident-reports] nearby alert error:', err.message);
  }
  try {
    // Report voice notes past AUDIO_RETENTION_DAYS: delete the audio, keep the transcript.
    await require('./incidentVoiceNotes').deleteExpiredAudio(now);
  } catch (err) {
    console.error('[voice-notes] retention error:', err.message);
  }
  try {
    // Welfare checks with no answer in time: tell the requester, the other contacts and admins.
    await require('./welfareEscalation').escalateDue(now);
  } catch (err) {
    console.error('[welfare] watcher error:', err.message);
  }
  try {
    await liveShareService.expireStale();
  } catch (err) {
    console.error('[live-share] expire error:', err.message);
  }
  try {
    // A WhatsApp check-in message left `pending` by a crash is marked failed, never re-sent blindly.
    await require('./checkinNotifier').sweepStalePending(now);
  } catch (err) {
    console.error('[checkin-notify] sweep error:', err.message);
  }
}

module.exports = {
  onExpired,
  runOnce,
};
