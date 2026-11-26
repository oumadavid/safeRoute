/**
 * A contact's reply to an alert on WhatsApp: ON MY WAY (OMW), REACHED (I REACHED THEM),
 * SECURITY (CALL SECURITY), optionally followed by a number from a list we sent.
 *
 * A reply applies only to an alert this contact actually received (their WhatsApp message for it was
 * accepted or delivered) in the last 24 hours, for a missed check-in that is still expired, an SOS
 * that is still active, or a welfare check that escalated and the student has still not answered. With one such alert the reply applies to it. With more, the contact gets a
 * numbered list, stored for a few minutes, and "REACHED 2" refers to that stored list.
 */
const Checkin = require('../models/Checkin');
const CheckinNotification = require('../models/CheckinNotification');
const Contact = require('../models/Contact');
const ContactResponse = require('../models/ContactResponse');
const EmergencyIncident = require('../models/EmergencyIncident');
const SosNotification = require('../models/SosNotification');
const User = require('../models/User');
const WelfareCheck = require('../models/WelfareCheck');
const WelfareNotification = require('../models/WelfareNotification');
const WhatsAppReplyChoice = require('../models/WhatsAppReplyChoice');
const { contactReplies: wording } = require('./whatsappWording');

const RECEIVED = ['sent', 'delivered', 'read'];
const ALERT_WINDOW_MS = 24 * 60 * 60 * 1000;
const CHOICE_TTL_MS = 10 * 60 * 1000;

// Effects of a recorded reply (step 3 fills these in): (reply, ctx) => Promise<{ body? }>.
const effects = [];
function onReply(effect) {
  effects.push(effect);
}

function parseReply(text) {
  const upper = String(text || '').trim().toUpperCase().replace(/[.!]+$/, '').replace(/\s+/g, ' ');
  const match = upper.match(/^(ON MY WAY|OMW|REACHED|I REACHED THEM|SECURITY|CALL SECURITY)(?: (\d{1,2}))?$/);
  if (!match) return null;
  const word = match[1];
  const response = word === 'ON MY WAY' || word === 'OMW' ? 'on_my_way'
    : word === 'REACHED' || word === 'I REACHED THEM' ? 'reached' : 'call_security';
  return { response, choice: match[2] ? Number(match[2]) : null };
}

async function studentFirstName(userId) {
  const user = await User.findById(userId).select('firstName').lean();
  return user ? user.firstName : 'the student';
}

/** Alerts this WhatsApp identity received and can still answer, newest first. */
async function openAlertsFor(identity, now = new Date()) {
  const contacts = await Contact.find({ whatsAppIdentityId: identity._id }).select('_id').lean();
  if (!contacts.length) return [];
  const contactIds = contacts.map((c) => c._id);
  const since = new Date(now.getTime() - ALERT_WINDOW_MS);

  const [checkinNotes, sosNotes, welfareNotes] = await Promise.all([
    CheckinNotification.find({ contactId: { $in: contactIds }, event: 'not_arrived', status: { $in: RECEIVED }, createdAt: { $gte: since } }).lean(),
    SosNotification.find({ contactId: { $in: contactIds }, event: 'sos', status: { $in: RECEIVED }, createdAt: { $gte: since } }).lean(),
    WelfareNotification.find({ contactId: { $in: contactIds }, event: { $in: ['welfare_no_reply', 'welfare_escalation'] }, status: { $in: RECEIVED }, createdAt: { $gte: since } }).lean(),
  ]);
  const [openCheckins, openSos, openWelfare] = await Promise.all([
    Checkin.find({ _id: { $in: checkinNotes.map((n) => n.checkinId) }, status: 'expired' }).select('_id').lean(),
    EmergencyIncident.find({ _id: { $in: sosNotes.map((n) => n.incidentId) }, status: 'active' }).select('_id').lean(),
    // Escalated and still unanswered by the student (a contact's REACHED does not change that).
    WelfareCheck.find({ _id: { $in: welfareNotes.map((n) => n.welfareCheckId) }, status: 'escalated' }).select('_id').lean(),
  ]);
  const openCheckinIds = new Set(openCheckins.map((c) => String(c._id)));
  const openSosIds = new Set(openSos.map((s) => String(s._id)));
  const openWelfareIds = new Set(openWelfare.map((w) => String(w._id)));

  const alerts = [
    ...checkinNotes.filter((n) => openCheckinIds.has(String(n.checkinId)))
      .map((n) => ({ targetType: 'checkin', targetId: n.checkinId, contactId: n.contactId, userId: n.userId, sentAt: n.createdAt })),
    ...sosNotes.filter((n) => openSosIds.has(String(n.incidentId)))
      .map((n) => ({ targetType: 'sos', targetId: n.incidentId, contactId: n.contactId, userId: n.userId, sentAt: n.createdAt })),
    ...welfareNotes.filter((n) => openWelfareIds.has(String(n.welfareCheckId)))
      .map((n) => ({ targetType: 'welfare', targetId: n.welfareCheckId, contactId: n.contactId, userId: n.userId, sentAt: n.createdAt })),
  ].sort((a, b) => b.sentAt - a.sentAt);

  const seen = new Set();
  return alerts.filter((a) => {
    const key = `${a.targetType}:${a.targetId}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

const sameAlert = (a, b) => a.targetType === b.targetType && String(a.targetId) === String(b.targetId);

/** Record the reply once, then run its effects. A retried webhook gets the same answer, without effects. */
async function applyReply({ alert, response, identity, messageId }) {
  const contact = await Contact.findById(alert.contactId).select('name').lean();
  let record;
  try {
    record = await ContactResponse.create({
      targetType: alert.targetType,
      targetId: alert.targetId,
      userId: String(alert.userId),
      contactId: alert.contactId,
      contactName: contact ? contact.name : undefined,
      identityId: identity._id,
      response,
      messageId,
    });
  } catch (err) {
    if (!(err && err.code === 11000)) throw err;
    record = await ContactResponse.findOne({ messageId }).lean();
    return { body: wording.recorded(record.response, await studentFirstName(record.userId)), record, repeated: true };
  }

  let body = wording.recorded(response, await studentFirstName(alert.userId));
  for (const effect of effects) {
    const result = await effect(record.toObject ? record.toObject() : record, { identity });
    if (result && result.body) body = result.body;
  }
  return { body, record };
}

/**
 * Handle a reply command from `identity`. Returns { body } — the reply — or null when `text` is not
 * a reply command.
 */
async function handleReplyCommand({ identity, text, messageId, now = new Date() }) {
  const command = parseReply(text);
  if (!command) return null;
  if (!identity || (identity.optIn && identity.optIn.status === 'opted_out')) return { body: wording.noAlert };

  // A retried webhook for a reply that was already recorded gets the same answer.
  const already = await ContactResponse.findOne({ messageId }).lean();
  if (already) return { body: wording.recorded(already.response, await studentFirstName(already.userId)) };

  const open = await openAlertsFor(identity, now);

  if (command.choice !== null) {
    const list = await WhatsAppReplyChoice.findOne({ identityId: identity._id, expiresAt: { $gt: now } }).lean();
    const option = list && list.options[command.choice - 1];
    if (!option) return { body: wording.choiceExpired };
    if (!open.some((a) => sameAlert(a, option))) return { body: wording.alertClosed(option.label) };
    return applyReply({ alert: option, response: command.response, identity, messageId });
  }

  if (open.length === 0) return { body: wording.noAlert };
  if (open.length === 1) return applyReply({ alert: open[0], response: command.response, identity, messageId });

  // More than one: store the numbered list this contact is shown, and ask.
  const options = [];
  for (const alert of open.slice(0, 9)) {
    options.push({ ...alert, label: wording.optionLabel(alert.targetType, await studentFirstName(alert.userId)) });
  }
  await WhatsAppReplyChoice.findOneAndUpdate(
    { identityId: identity._id },
    { $set: { options: options.map(({ sentAt, ...o }) => o), expiresAt: new Date(now.getTime() + CHOICE_TTL_MS) } },
    { upsert: true }
  );
  return { body: wording.choose(command.response, options.map((o) => o.label)) };
}

module.exports = {
  CHOICE_TTL_MS,
  handleReplyCommand,
  onReply,
  openAlertsFor,
  parseReply,
};
