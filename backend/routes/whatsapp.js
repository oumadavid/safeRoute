const express = require('express');
const { safeEqual, verifyMetaSignature } = require('../services/whatsappSignature');
const { channelStatus, getProvider } = require('../services/whatsappService');
const { deliverReplies, handleWebhookPayload } = require('../services/whatsappInbound');

const router = express.Router();

function hubFields(query) {
  const nested = query.hub && typeof query.hub === 'object' ? query.hub : {};
  return {
    mode: query['hub.mode'] || nested.mode || '',
    token: query['hub.verify_token'] || nested.verify_token || '',
    challenge: query['hub.challenge'] || nested.challenge || '',
  };
}

router.get('/health', (req, res) => {
  res.status(200).json(channelStatus());
});

router.get('/webhook', (req, res) => {
  const expected = process.env.WHATSAPP_VERIFY_TOKEN;
  const { mode, token, challenge } = hubFields(req.query);
  if (!expected || mode !== 'subscribe' || !challenge || !safeEqual(token, expected)) {
    console.warn('[whatsapp] rejected webhook verification');
    return res.status(403).json({ message: 'Verification failed' });
  }
  return res.status(200).send(String(challenge));
});

router.post('/webhook', async (req, res) => {
  // Replies go out through the selected provider, so only that provider's webhook is open.
  if (getProvider() !== 'meta') {
    console.warn('[whatsapp] Meta webhook called while WHATSAPP_PROVIDER is not meta');
    return res.status(404).json({ message: 'Meta webhook is not enabled' });
  }
  const raw = req.body;
  if (!Buffer.isBuffer(raw) || !verifyMetaSignature(raw, req.get('x-hub-signature-256'), process.env.WHATSAPP_APP_SECRET)) {
    console.warn('[whatsapp] rejected unsigned webhook');
    return res.status(403).json({ message: 'Invalid signature' });
  }

  let payload;
  try {
    payload = JSON.parse(raw.toString('utf8'));
  } catch {
    console.warn('[whatsapp] rejected webhook with invalid JSON');
    return res.status(400).json({ message: 'Invalid JSON' });
  }

  let toSend;
  try {
    toSend = await handleWebhookPayload(payload);
  } catch (err) {
    console.error('[whatsapp] webhook failed:', err.message);
    return res.status(500).json({ message: 'Webhook failed' });
  }

  // Answer Meta first; replies are already claimed, so sending later cannot double-send.
  res.status(200).json({ received: true });
  deliverReplies(toSend);
  return undefined;
});

module.exports = router;
