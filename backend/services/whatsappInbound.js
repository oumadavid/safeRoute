const WhatsAppMessage = require('../models/WhatsAppMessage');
const { ACK, sendText } = require('./whatsappService');
const { readWebhook } = require('./whatsappPayload');

function providerDate(timestamp) {
  const seconds = Number(timestamp);
  if (!Number.isFinite(seconds) || seconds <= 0) return undefined;
  return new Date(seconds * 1000);
}

function isDuplicate(err) {
  return Boolean(err && err.code === 11000);
}

async function recordInbound(message) {
  try {
    await WhatsAppMessage.create({
      direction: 'inbound',
      phone: message.from,
      providerId: message.id,
      bodySummary: message.summary,
      status: 'received',
      providerTimestamp: providerDate(message.timestamp),
    });
    return true;
  } catch (err) {
    if (isDuplicate(err)) return false;
    throw err;
  }
}

/** Insert the outbound row first so a retried webhook cannot send a second reply. */
async function claimReply(message) {
  try {
    return await WhatsAppMessage.create({
      direction: 'outbound',
      phone: message.from,
      replyToProviderId: message.id,
      bodySummary: ACK,
      status: 'pending',
    });
  } catch (err) {
    if (isDuplicate(err)) return null;
    throw err;
  }
}

/** Send one claimed reply and record the outcome. Never throws. */
async function sendReply(row) {
  try {
    const result = await sendText(row.phone, ACK);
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

async function applyStatus(status) {
  const update = { status: status.status };
  const at = providerDate(status.timestamp);
  if (at) update.providerTimestamp = at;
  if (status.error) update.error = String(status.error).slice(0, 300);
  await WhatsAppMessage.updateOne(
    { providerId: status.id, direction: 'outbound' },
    { $set: update }
  );
}

/**
 * Writes everything the webhook must not lose before it answers: the inbound row,
 * the outbound claim, and status updates. Returns the claimed outbound rows; the
 * caller sends them with `deliverReplies` after responding.
 */
async function handleWebhookPayload(payload) {
  const { messages, statuses } = readWebhook(payload);
  const toSend = [];

  for (const message of messages) {
    const created = await recordInbound(message);
    if (!created) {
      const reply = await WhatsAppMessage.findOne({
        direction: 'outbound',
        replyToProviderId: message.id,
      }).select('_id').lean();
      if (reply) continue;
    }
    const row = await claimReply(message);
    if (row) toSend.push(row);
  }

  for (const status of statuses) {
    await applyStatus(status);
  }

  return toSend;
}

module.exports = {
  deliverReplies,
  handleWebhookPayload,
};
