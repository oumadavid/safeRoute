const WhatsAppMessage = require('../models/WhatsAppMessage');
const { ACK, sendText } = require('./whatsappService');
const { decideSend } = require('./whatsappOutbound');
const { readWebhook } = require('./whatsappPayload');
const { readTwilioMessage, readTwilioStatus } = require('./twilioPayload');
const { resolveIdentity } = require('./whatsappIdentity');
const { handleCommand } = require('./whatsappCommands');
const checkinNotifier = require('./checkinNotifier');

function providerDate(timestamp) {
  const seconds = Number(timestamp);
  if (!Number.isFinite(seconds) || seconds <= 0) return undefined;
  return new Date(seconds * 1000);
}

function isDuplicate(err) {
  return Boolean(err && err.code === 11000);
}

async function recordInbound(message, identity) {
  try {
    await WhatsAppMessage.create({
      direction: 'inbound',
      phone: message.from,
      providerId: message.id,
      bodySummary: message.summary,
      status: 'received',
      providerTimestamp: providerDate(message.timestamp),
      identityId: identity ? identity._id : undefined,
    });
    return true;
  } catch (err) {
    if (isDuplicate(err)) return false;
    throw err;
  }
}

/**
 * Insert the outbound row first so a retried webhook cannot send a second reply.
 * The outbound rules (whatsappOutbound.decideSend) run here: a refused reply is stored as
 * `refused` with the reason and is not sent. Returns the row to send, or null.
 */
async function claimReply(message, identity, { body = ACK, kind = 'command_reply' } = {}) {
  const decision = decideSend(identity, { kind });
  try {
    const row = await WhatsAppMessage.create({
      direction: 'outbound',
      phone: message.from,
      replyToProviderId: message.id,
      bodySummary: body,
      status: decision.ok ? 'pending' : 'refused',
      error: decision.ok ? undefined : decision.reason,
      identityId: identity ? identity._id : undefined,
      kind,
    });
    return decision.ok ? row : null;
  } catch (err) {
    if (isDuplicate(err)) return null;
    throw err;
  }
}

/** Send one claimed reply and record the outcome. Never throws. */
async function sendReply(row) {
  try {
    const result = await sendText(row.phone, row.bodySummary);
    await WhatsAppMessage.updateOne(
      { _id: row._id, status: 'pending' },
      { $set: { providerId: result.providerId, status: 'sent' } }
    );
  } catch (err) {
    const error = String((err && err.message) || 'send failed').slice(0, 300);
    console.error('[whatsapp] outbound failed:', error);
    try {
      await WhatsAppMessage.updateOne({ _id: row._id }, { $set: { status: 'failed', error } });
    } catch (saveErr) {
      console.error('[whatsapp] could not mark outbound failed:', saveErr.message);
    }
  }
}

/**
 * Runs after the webhook has answered 200. Each reply is sent one at a time;
 * a failure marks that row `failed` and the rest still go out.
 */
function deliverReplies(rows) {
  return (async () => {
    for (const row of rows || []) {
      await sendReply(row);
    }
  })().catch((err) => console.error('[whatsapp] reply delivery failed:', err && err.message));
}

// Delivery order. A status only replaces one ranked below it, so a late `sent`
// never overwrites `delivered`. `failed` is outside the ranking: it always applies,
// and once a row is `failed` no success status replaces it.
const STATUS_RANK = { pending: 0, sent: 1, delivered: 2, read: 3 };

function statusesBelow(status) {
  const rank = STATUS_RANK[status];
  return Object.keys(STATUS_RANK).filter((name) => STATUS_RANK[name] < rank);
}

async function applyStatus(status) {
  const isFailure = status.status === 'failed';
  if (!isFailure && STATUS_RANK[status.status] === undefined) {
    console.warn('[whatsapp] ignored unknown status:', status.status);
    return;
  }

  const update = { status: status.status };
  const at = providerDate(status.timestamp);
  if (at) update.providerTimestamp = at;
  if (status.error) update.error = String(status.error).slice(0, 300);

  // The condition lives in the filter, so two callbacks racing cannot move a row backwards.
  const filter = { providerId: status.id, direction: 'outbound' };
  if (!isFailure) filter.status = { $in: statusesBelow(status.status) };
  await WhatsAppMessage.updateOne(filter, { $set: update });
  // A check-in message to a contact keeps its own status in step (e.g. a later undelivered).
  await checkinNotifier.syncStatus({ providerId: status.id, status: status.status, error: status.error });
}

/**
 * Writes everything a webhook must not lose before it answers: the inbound row,
 * the outbound claim, and status updates. Returns the claimed outbound rows; the
 * caller sends them with `deliverReplies` after responding.
 *
 * Provider-neutral: `messages` are `{ id, from, summary, timestamp }` and `statuses` are
 * `{ id, status, timestamp, error }`, with `id` being the provider's message id
 * (a Meta wamid or a Twilio MessageSid). Both use the same unique indexes.
 */
async function handleEvents({ messages = [], statuses = [] } = {}) {
  const toSend = [];

  for (const message of messages) {
    // Who wrote, and that they just wrote (opens the 24-hour window).
    const identity = message.sender ? await resolveIdentity(message.sender) : null;
    const created = await recordInbound(message, identity);
    if (!created) {
      const reply = await WhatsAppMessage.findOne({
        direction: 'outbound',
        replyToProviderId: message.id,
      }).select('_id').lean();
      if (reply) continue;
    }
    // Apply the command (LINK, START, STOP, ...) first, so the reply is decided on the new status.
    // Every effect is keyed on message.id, so a retried webhook does not apply it twice.
    const outcome = identity
      ? await handleCommand({ message, identity })
      : { identity, body: ACK, kind: 'command_reply' };
    // No reply now: the command answers later (e.g. a photo is checked in the background, then the
    // result is sent). Its effects are keyed on message.id, so a retried webhook does not repeat them.
    if (outcome.body == null) continue;
    const row = await claimReply(message, outcome.identity, { body: outcome.body, kind: outcome.kind });
    if (row) toSend.push(row);
  }

  for (const status of statuses) {
    await applyStatus(status);
  }

  return toSend;
}

/** Meta Cloud API webhook body. */
async function handleWebhookPayload(payload) {
  return handleEvents(readWebhook(payload));
}

/** Twilio inbound message webhook form fields. */
async function handleTwilioMessage(params) {
  return handleEvents(readTwilioMessage(params));
}

/** Twilio status callback form fields. Same forward-only rule as Meta statuses. */
async function handleTwilioStatus(params) {
  await handleEvents(readTwilioStatus(params));
}

module.exports = {
  deliverReplies,
  handleEvents,
  handleTwilioMessage,
  handleTwilioStatus,
  handleWebhookPayload,
};
