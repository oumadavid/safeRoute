/**
 * WhatsApp messages to a student's contacts about a check-in, an SOS or a welfare check, and short notes to the
 * student. Everything goes through whatsappOutbound, so opt-in, the 24-hour window and template
 * rules are enforced there.
 *
 * Delivery per contact: an approved template when one is configured for the event; otherwise a
 * free-form message, which needs the contact's open 24-hour window; otherwise it is refused and the
 * reason is recorded. Each (target, contact, event) is claimed as `pending` before sending, in
 * CheckinNotification (check-ins), SosNotification (SOS) or WelfareNotification (welfare checks).
 */
const CheckinNotification = require('../models/CheckinNotification');
const SosNotification = require('../models/SosNotification');
const WelfareNotification = require('../models/WelfareNotification');
const WhatsAppIdentity = require('../models/WhatsAppIdentity');
const { decideSend, sendWhatsApp } = require('./whatsappOutbound');
const { getProvider } = require('./whatsappService');
const { templateConfig } = require('./whatsappTemplates');
const { contactAlerts } = require('./whatsappWording');

const EVENT_TEMPLATE = {
  started: 'walk_started',
  arrived: 'arrival',
  arrived_late: 'arrived_late',
  cancelled: 'walk_cancelled',
  not_arrived: 'missed_checkin',
  sos: 'sos',
  contact_reached: 'contact_reached',
  safe: 'sos_safe',
  welfare_answer: 'welfare_answer',
  welfare_late_answer: 'welfare_answer',
  welfare_no_reply: 'welfare_no_reply',
  welfare_escalation: 'welfare_escalation',
};

// Where each kind of target keeps its notification rows.
const TARGETS = {
  checkin: { model: CheckinNotification, key: 'checkinId' },
  sos: { model: SosNotification, key: 'incidentId' },
  welfare: { model: WelfareNotification, key: 'welfareCheckId' },
};
const MODELS = [CheckinNotification, SosNotification, WelfareNotification];

const STALE_PENDING_MS = 10 * 60 * 1000;

function isDuplicate(err) {
  return Boolean(err && err.code === 11000);
}

async function identityFor(contact) {
  if (!contact || !contact.whatsAppIdentityId) return null;
  return WhatsAppIdentity.findById(contact.whatsAppIdentityId).lean();
}

/** Template when configured for this event, otherwise a free-form message. */
function plannedKind(event) {
  return templateConfig(EVENT_TEMPLATE[event], getProvider()) ? 'template' : 'message';
}

/**
 * Whether `contact` would get this event on WhatsApp right now, without sending:
 * `{ ok: true }` or `{ ok: false, reason }`. Used to tell the student, before anything is sent.
 */
async function predict(contact, event) {
  const identity = await identityFor(contact);
  if (!identity) return { ok: false, reason: 'not_linked' };
  return decideSend(identity, { kind: plannedKind(event), templateKey: EVENT_TEMPLATE[event] });
}

async function deliverOne(model, row, contact, { event, vars }) {
  try {
    const identity = await identityFor(contact);
    if (!identity) {
      await model.updateOne({ _id: row._id }, { $set: { status: 'refused', reason: 'not_linked' } });
      return { status: 'refused', reason: 'not_linked' };
    }
    const kind = plannedKind(event);
    const result = await sendWhatsApp(kind === 'template'
      ? { identity, kind, templateKey: EVENT_TEMPLATE[event], variables: vars }
      : { identity, kind, body: contactAlerts[event](vars) });
    const status = result.status; // sent | refused | failed
    await model.updateOne(
      { _id: row._id, status: 'pending' },
      { $set: {
        status,
        reason: result.reason || result.error || undefined,
        identityId: identity._id,
        messageRowId: result.rowId,
        providerId: result.providerId,
      } }
    );
    return { status, reason: result.reason || result.error };
  } catch (err) {
    const reason = String((err && err.message) || 'error').slice(0, 300);
    await model.updateOne({ _id: row._id, status: 'pending' }, { $set: { status: 'failed', reason } }).catch(() => {});
    console.error('[contact-notify] send failed:', reason);
    return { status: 'failed', reason };
  }
}

/**
 * Send `event` about a target to each contact, once.
 * `target`: { type: 'checkin' | 'sos' | 'welfare', id, userId }. `contacts` are Contact documents.
 * Returns [{ contact, status, reason }]; a contact already claimed for this event is `already_sent`.
 * Never throws.
 */
async function notifyTarget({ target, contacts, event, vars }) {
  const { model, key } = TARGETS[target.type];
  const results = [];
  for (const contact of contacts || []) {
    let row;
    try {
      row = await model.create({ [key]: target.id, contactId: contact._id, userId: String(target.userId), event, status: 'pending' });
    } catch (err) {
      if (isDuplicate(err)) {
        results.push({ contact, status: 'already_sent' });
        continue;
      }
      console.error('[contact-notify] claim failed:', err.message);
      results.push({ contact, status: 'failed', reason: 'claim_failed' });
      continue;
    }
    results.push({ contact, ...(await deliverOne(model, row, contact, { event, vars })) });
  }
  return results;
}

/** Check-in messages (started, arrived, arrived late, cancelled, not arrived, contact reached). */
function notifyContacts({ checkin, contacts, event, vars }) {
  return notifyTarget({ target: { type: 'checkin', id: checkin._id, userId: checkin.userId }, contacts, event, vars });
}

/** SOS messages (sos, contact reached, safe). */
function notifySosContacts({ incident, contacts, event, vars }) {
  return notifyTarget({ target: { type: 'sos', id: incident._id, userId: incident.userId }, contacts, event, vars });
}

/** Welfare check messages (answer, late answer, no reply, escalation, contact reached). */
function notifyWelfareContacts({ check, contacts, event, vars }) {
  return notifyTarget({ target: { type: 'welfare', id: check._id, userId: check.userId }, contacts, event, vars });
}

/** A short note to the student on WhatsApp (free-form: needs their opt-in and open window). */
async function tellStudent(userId, body) {
  try {
    const identity = await WhatsAppIdentity.findOne({ userId }).lean();
    if (!identity) return { status: 'refused', reason: 'not_linked' };
    return await sendWhatsApp({ identity, kind: 'message', body });
  } catch (err) {
    console.error('[contact-notify] student note failed:', err.message);
    return { status: 'failed', reason: err.message };
  }
}

// Same forward-only rule as WhatsAppMessage statuses.
const RANK = { pending: 0, sent: 1, delivered: 2, read: 3 };

/** Apply a provider status callback (already mapped to sent/delivered/read/failed) to the notification. */
async function syncStatus({ providerId, status, error }) {
  if (!providerId) return;
  for (const model of MODELS) {
    if (status === 'failed') {
      await model.updateOne(
        { providerId, status: { $ne: 'refused' } },
        { $set: { status: 'failed', ...(error ? { reason: String(error).slice(0, 300) } : {}) } }
      );
    } else if (RANK[status] !== undefined) {
      const below = Object.keys(RANK).filter((s) => RANK[s] < RANK[status]);
      await model.updateOne({ providerId, status: { $in: below } }, { $set: { status } });
    }
  }
}

/**
 * A row still `pending` long after its claim means the process stopped between the claim and the
 * send. It is marked failed (`interrupted`) and not re-sent, since the provider may already have
 * accepted it. SMS and email alerts never depend on these rows.
 */
async function sweepStalePending(now = new Date()) {
  let total = 0;
  for (const model of MODELS) {
    const result = await model.updateMany(
      { status: 'pending', updatedAt: { $lt: new Date(now.getTime() - STALE_PENDING_MS) } },
      { $set: { status: 'failed', reason: 'interrupted' } }
    );
    total += result.modifiedCount;
  }
  if (total) console.warn(`[contact-notify] marked ${total} interrupted notification(s) failed`);
  return total;
}

module.exports = {
  EVENT_TEMPLATE,
  STALE_PENDING_MS,
  notifyContacts,
  notifySosContacts,
  notifyWelfareContacts,
  predict,
  sweepStalePending,
  syncStatus,
  tellStudent,
};
