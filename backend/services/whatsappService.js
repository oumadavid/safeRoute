const axios = require('axios');

const ACK = 'SafeRoute received this. No commands are available on this number yet.';

function channelStatus() {
  const ready = Boolean(
    process.env.WHATSAPP_TOKEN
    && process.env.WHATSAPP_PHONE_NUMBER_ID
    && process.env.WHATSAPP_APP_SECRET
    && process.env.WHATSAPP_VERIFY_TOKEN
  );
  return {
    status: ready ? 'ok' : 'unconfigured',
    provider: 'meta',
    sandboxNumber: process.env.WHATSAPP_SANDBOX_NUMBER || null,
  };
}

/** One function in, one Graph API call out. `to` is a phone number; `body` is the text. */
async function sendText(to, body) {
  const token = process.env.WHATSAPP_TOKEN;
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  const version = process.env.WHATSAPP_GRAPH_VERSION || 'v21.0';
  if (!token || !phoneNumberId) {
    throw new Error('WhatsApp is not configured (WHATSAPP_TOKEN / WHATSAPP_PHONE_NUMBER_ID).');
  }

  const recipient = String(to || '').replace(/\D/g, '');
  if (!recipient) throw new Error('WhatsApp recipient is missing.');

  const response = await axios.post(
    `https://graph.facebook.com/${version}/${phoneNumberId}/messages`,
    {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: recipient,
      type: 'text',
      text: { preview_url: false, body: String(body || '') },
    },
    {
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      timeout: 15000,
    }
  );

  const providerId = response.data && response.data.messages && response.data.messages[0]
    && response.data.messages[0].id;
  if (!providerId) throw new Error('WhatsApp send returned no message id.');
  return { providerId: String(providerId) };
}

module.exports = {
  ACK,
  channelStatus,
  sendText,
};
