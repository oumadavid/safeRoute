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

async function sendReply(message) {
  const row = await claimReply(message);
  if (!row) return;

  try {
    const result = await sendText(message.from, ACK);
    row.providerId = result.providerId;
    row.status = 'sent';
    await row.save();
  } catch (err) {
    row.status = 'failed';
    row.error = String(err.message || 'send failed').slice(0, 300);
    await row.save();
    console.error('[whatsapp] outbound failed:', row.error);
  }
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

async function handleWebhookPayload(payload) {
  const { messages, statuses } = readWebhook(payload);

  for (const message of messages) {
    const created = await recordInbound(message);
    if (!created) {
      const reply = await WhatsAppMessage.findOne({
        direction: 'outbound',
        replyToProviderId: message.id,
      }).select('_id').lean();
      if (reply) continue;
    }
    await sendReply(message);
  }

  for (const status of statuses) {
    await applyStatus(status);
  }
}

module.exports = {
  handleWebhookPayload,
};
