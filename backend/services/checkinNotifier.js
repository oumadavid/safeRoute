/**
 * WhatsApp messages to a check-in's contacts (started, arrived, arrived late, cancelled, not arrived)
 * and short notes to the student. Everything goes through whatsappOutbound, so opt-in, the 24-hour
 * window and template rules are enforced there.
 *
 * Delivery per contact: an approved template when one is configured for the event; otherwise a
 * free-form message, which needs the contact's open 24-hour window; otherwise it is refused and the
 * reason is recorded. Each (check-in, contact, event) is claimed as `pending` before sending.
 */
const CheckinNotification = require('../models/CheckinNotification');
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
};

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

async function deliverOne(row, contact, { event, vars }) {
  try {
    const identity = await identityFor(contact);
    if (!identity) {
      await CheckinNotification.updateOne({ _id: row._id }, { $set: { status: 'refused', reason: 'not_linked' } });
      return { status: 'refused', reason: 'not_linked' };
    }
    const kind = plannedKind(event);
    const result = await sendWhatsApp(kind === 'template'
      ? { identity, kind, templateKey: EVENT_TEMPLATE[event], variables: vars }
      : { identity, kind, body: contactAlerts[event](vars) });
    const status = result.status === 'sent' ? 'sent' : result.status; // sent | refused | failed
    await CheckinNotification.updateOne(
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
    await CheckinNotification.updateOne({ _id: row._id, status: 'pending' }, { $set: { status: 'failed', reason } })
      .catch(() => {});
    console.error('[checkin-notify] send failed:', reason);
    return { status: 'failed', reason };
  }
}

/**
 * Send `event` about `checkin` to each contact, once. `contacts` are Contact documents.
 * `vars`: { studentName, place, deadline }. Returns [{ contact, status, reason }] for contacts this
 * call claimed; contacts already claimed by an earlier call are skipped (status `already_sent`).
 * Never throws.
 */
async function notifyContacts({ checkin, contacts, event, vars }) {
  const results = [];
  for (const contact of contacts || []) {
    let row;
    try {
      row = await CheckinNotification.create({
        checkinId: checkin._id,
        contactId: contact._id,
        userId: String(checkin.userId),
        event,
        status: 'pending',
      });
    } catch (err) {
      if (isDuplicate(err)) {
        results.push({ contact, status: 'already_sent' });
        continue;
      }
      console.error('[checkin-notify] claim failed:', err.message);
      results.push({ contact, status: 'failed', reason: 'claim_failed' });
      continue;
    }
    results.push({ contact, ...(await deliverOne(row, contact, { event, vars })) });
  }
  return results;
}

/** A short note to the student on WhatsApp (free-form: needs their opt-in and open window). */
async function tellStudent(userId, body) {
  try {
    const identity = await WhatsAppIdentity.findOne({ userId }).lean();
    if (!identity) return { status: 'refused', reason: 'not_linked' };
    return await sendWhatsApp({ identity, kind: 'message', body });
  } catch (err) {
    console.error('[checkin-notify] student note failed:', err.message);
    return { status: 'failed', reason: err.message };
  }
}

// Same forward-only rule as WhatsAppMessage statuses.
const RANK = { pending: 0, sent: 1, delivered: 2, read: 3 };

/** Apply a provider status callback (already mapped to sent/delivered/read/failed) to the notification. */
async function syncStatus({ providerId, status, error }) {
  if (!providerId) return;
  if (status === 'failed') {
    await CheckinNotification.updateOne(
      { providerId, status: { $ne: 'refused' } },
      { $set: { status: 'failed', ...(error ? { reason: String(error).slice(0, 300) } : {}) } }
    );
    return;
  }
  if (RANK[status] === undefined) return;
  const below = Object.keys(RANK).filter((s) => RANK[s] < RANK[status]);
  await CheckinNotification.updateOne({ providerId, status: { $in: below } }, { $set: { status } });
}

/**
 * A row still `pending` long after its claim means the process stopped between the claim and the
 * send. It is marked failed (`interrupted`) and not re-sent, since the provider may already have
 * accepted it. SMS and email alerts never depend on these rows.
 */
async function sweepStalePending(now = new Date()) {
  const result = await CheckinNotification.updateMany(
    { status: 'pending', updatedAt: { $lt: new Date(now.getTime() - STALE_PENDING_MS) } },
    { $set: { status: 'failed', reason: 'interrupted' } }
  );
  if (result.modifiedCount) console.warn(`[checkin-notify] marked ${result.modifiedCount} interrupted notification(s) failed`);
  return result.modifiedCount;
}

module.exports = {
  EVENT_TEMPLATE,
  STALE_PENDING_MS,
  notifyContacts,
  predict,
  sweepStalePending,
  syncStatus,
  tellStudent,
};
