/**
 * The student's side of a welfare check (Sprint 5).
 *
 * Asking: the student is always asked in the app (inbox and push, `welfare_check`, not behind a switch),
 * and also on WhatsApp when their WhatsApp is linked and opted in: a free-form message inside their
 * 24-hour window, or the approved `welfare_question` template when one is configured. The app is used
 * even when they are not opted in to WhatsApp, so a check never silently asks nobody. The requester is
 * told the same thing either way and never learns the student's WhatsApp status.
 *
 * Answering (WhatsApp SAFE / NEED HELP / CALL ME, or the app): each check moves by one atomic update,
 * pending → answered, or, if the timeout already escalated it, escalated → answered_late. So an
 * answer and the watcher never both win; a losing answer is handled as a late answer.
 *   SAFE       the requester hears it (late: and the contacts told about the missing answer).
 *              It never closes an SOS: the student is reminded to send CLOSE SOS.
 *   CALL ME    the requester is asked to call (with the student's phone number when saved).
 *   NEED HELP  opens an SOS through the shared SOS path unless one is already open (also late, and
 *              even with no check open), with live share when a recent location exists.
 */
const Contact = require('../models/Contact');
const User = require('../models/User');
const WelfareCheck = require('../models/WelfareCheck');
const WhatsAppIdentity = require('../models/WhatsAppIdentity');
const config = require('../config/welfareCheck');
const notificationService = require('./notificationService');
const notifier = require('./checkinNotifier');
const sosService = require('./sosService');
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

const ANSWER_WORDS = {
  SAFE: 'safe',
  "I'M SAFE": 'safe',
  'IM SAFE': 'safe',
  'I AM SAFE': 'safe',
  'NEED HELP': 'need_help',
  // SOS on WhatsApp (Sprint 6): the same as NEED HELP. Report confirmations say "send SOS".
  SOS: 'need_help',
  'I NEED HELP': 'need_help',
  'HELP ME': 'need_help',
  'CALL ME': 'call_me',
  'PLEASE CALL ME': 'call_me',
};
const ANSWERS = ['safe', 'need_help', 'call_me'];

function parseAnswer(text) {
  return ANSWER_WORDS[sosService.commandText(text)] || null;
}

/** Checks the student can still answer: waiting, or escalated within LATE_ANSWER_MS. Oldest first. */
async function openChecksFor(userId, now = new Date()) {
  return WelfareCheck.find({
    userId,
    $or: [
      { status: 'pending' },
      { status: 'escalated', escalatedAt: { $gte: new Date(now.getTime() - config.LATE_ANSWER_MS) } },
    ],
  }).sort({ createdAt: 1 }).lean();
}

/** One atomic transition: pending → answered, else (the timeout won) escalated → answered_late. */
async function recordAnswer(check, { answer, via, sosIncidentId, now }) {
  const set = { answer, answeredAt: now, answeredVia: via, ...(sosIncidentId ? { sosIncidentId } : {}) };
  const onTime = await WelfareCheck.findOneAndUpdate(
    { _id: check._id, status: 'pending' },
    { $set: { status: 'answered', ...set } },
    { new: true }
  ).lean();
  if (onTime) return { check: onTime, late: false };
  const late = await WelfareCheck.findOneAndUpdate(
    { _id: check._id, status: 'escalated', escalatedAt: { $gte: new Date(now.getTime() - config.LATE_ANSWER_MS) } },
    { $set: { status: 'answered_late', ...set } },
    { new: true }
  ).lean();
  return late ? { check: late, late: true } : null;
}

/** Pass the answer on: on time to the requester; late to the requester and the contacts told about it. */
async function tellAbout({ check, late }, { user, sosOpened }) {
  const answerText = wording.answerText({ answer: check.answer, studentName: user.firstName || 'They', phone: user.phone, sosOpened });
  const ids = [check.requesterContactId, ...(late ? check.escalatedContactIds || [] : [])];
  const contacts = await Contact.find({ _id: { $in: ids } }).lean();
  if (!contacts.length) return;
  await notifier.notifyWelfareContacts({ check, contacts, event: late ? 'welfare_late_answer' : 'welfare_answer', vars: { answerText } });
}

/**
 * The student answers. From WhatsApp every open check is answered; from the app, `checkIds` limits it.
 * NEED HELP opens an SOS unless one is open, whether or not a check is still open.
 * Returns { recorded: [{ check, late }], sos: { opened, incident, live } | null, sosOpen }.
 */
async function answerChecks({ userId, answer, via, checkIds, location, now = new Date() }) {
  if (!ANSWERS.includes(answer)) throw new Error(`unknown answer ${answer}`);
  const user = await User.findById(userId).select('firstName lastName phone').lean();
  let open = await openChecksFor(userId, now);
  if (checkIds) open = open.filter((c) => checkIds.some((id) => String(id) === String(c._id)));

  let sos = null;
  if (answer === 'need_help') {
    sos = await sosService.openSosIfNone({
      userId,
      location,
      additionalInfo: open.length ? 'Answered NEED HELP to a welfare check' : 'Sent NEED HELP',
      now,
    });
  }

  const recorded = [];
  for (const check of open) {
    const result = await recordAnswer(check, { answer, via, sosIncidentId: sos && sos.incident ? sos.incident._id : undefined, now });
    if (result) recorded.push(result);
  }
  await Promise.allSettled(recorded.map((r) => tellAbout(r, { user: user || {}, sosOpened: Boolean(sos && sos.opened) })
    .catch((err) => console.error('[welfare] passing on the answer failed:', err.message))));

  const sosOpen = answer === 'need_help' || Boolean(await sosService.activeSosFor(userId));
  return { recorded, sos, sosOpen };
}

const withoutPrefix = (line) => line.replace(/^PLACEHOLDER: /, '');

function studentReply(answer, { recorded, sos, sosOpen }) {
  if (answer === 'need_help') return sos && sos.opened ? wording.needHelpSent(sos.live) : wording.needHelpAlreadyOpen;
  if (!recorded.length) return answer === 'safe' && sosOpen ? wording.sosStillOpen : wording.nothingOpen;
  const names = [...new Set(recorded.map((r) => r.check.requesterName || 'your contact'))].join(' and ');
  const line = wording.answered(answer, names);
  return answer === 'safe' && sosOpen ? `${line} ${withoutPrefix(wording.sosStillOpen)}` : line;
}

/** SAFE / NEED HELP / CALL ME on WhatsApp. Returns { body } or null when it is not one of them. */
async function handleStudentAnswer({ identity, text, now = new Date() }) {
  const answer = parseAnswer(text);
  if (!answer) return null;
  if (!identity || !identity.userId) return { body: wording.notStudent };
  const result = await answerChecks({ userId: identity.userId, answer, via: 'whatsapp', now });
  return { body: studentReply(answer, result) };
}

module.exports = {
  ANSWERS,
  answerChecks,
  askStudent,
  handleStudentAnswer,
  openChecksFor,
  parseAnswer,
  recordAnswer,
  studentReply,
};
