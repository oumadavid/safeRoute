const express = require('express');
const { protect } = require('../middlewares/auth');
const whatsappAccount = require('../services/whatsappAccount');
const { LinkIssueLimitError } = require('../services/whatsappLinking');
const { safeEqual, verifyMetaSignature } = require('../services/whatsappSignature');
const { channelStatus, getProvider } = require('../services/whatsappService');
const { formParams, twilioPublicUrl, verifyTwilioSignature } = require('../services/twilioSignature');
const {
  deliverReplies,
  handleTwilioMessage,
  handleTwilioStatus,
  handleWebhookPayload,
} = require('../services/whatsappInbound');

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

// ── The signed-in user's own WhatsApp connection ────────────────────────────

/** Start linking: a 15-minute code, the LINK command to send, and a wa.me link that pre-fills it. */
router.post('/link', protect, async (req, res) => {
  try {
    res.status(201).json(await whatsappAccount.startUserLink(req.user._id));
  } catch (err) {
    if (err instanceof LinkIssueLimitError) return res.status(429).json({ message: err.message });
    console.error('POST /whatsapp/link error:', err.message);
    return res.status(500).json({ message: 'Could not start WhatsApp linking.' });
  }
});

router.get('/status', protect, async (req, res) => {
  try {
    res.json(await whatsappAccount.getUserStatus(req.user._id));
  } catch (err) {
    console.error('GET /whatsapp/status error:', err.message);
    res.status(500).json({ message: 'Could not read WhatsApp status.' });
  }
});

router.delete('/link', protect, async (req, res) => {
  try {
    await whatsappAccount.unlinkUser(req.user._id);
    res.json(await whatsappAccount.getUserStatus(req.user._id));
  } catch (err) {
    console.error('DELETE /whatsapp/link error:', err.message);
    res.status(500).json({ message: 'Could not disconnect WhatsApp.' });
  }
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

// ── Twilio ───────────────────────────────────────────────────────────────────
// Twilio posts application/x-www-form-urlencoded and signs it with X-Twilio-Signature.
// server.js keeps these bodies raw so the exact fields can be checked.

const EMPTY_TWIML = '<?xml version="1.0" encoding="UTF-8"?><Response></Response>';

/** Returns the signed form fields, or sends the rejection and returns null. */
function signedTwilioParams(req, res) {
  if (getProvider() !== 'twilio') {
    console.warn('[whatsapp] Twilio webhook called while WHATSAPP_PROVIDER is not twilio');
    res.status(404).json({ message: 'Twilio webhook is not enabled' });
    return null;
  }
  const raw = req.body;
  const url = twilioPublicUrl(process.env.TWILIO_WEBHOOK_URL, req.originalUrl);
  const params = Buffer.isBuffer(raw) ? formParams(raw) : null;
  if (!params || !url || !verifyTwilioSignature(process.env.TWILIO_AUTH_TOKEN, req.get('x-twilio-signature'), url, params)) {
    console.warn('[whatsapp] rejected unsigned Twilio webhook');
    res.status(403).json({ message: 'Invalid signature' });
    return null;
  }
  return params;
}

router.post('/twilio/webhook', async (req, res) => {
  const params = signedTwilioParams(req, res);
  if (!params) return undefined;

  let toSend;
  try {
    toSend = await handleTwilioMessage(params);
  } catch (err) {
    console.error('[whatsapp] Twilio webhook failed:', err.message);
    return res.status(500).json({ message: 'Webhook failed' });
  }

  // Answer Twilio first. Empty TwiML: the reply goes out through the Messages API,
  // and it is already claimed, so sending later cannot double-send.
  res.status(200).type('text/xml').send(EMPTY_TWIML);
  deliverReplies(toSend);
  return undefined;
});

// Twilio does not promise callbacks in order; applyStatus only moves a row forward.
router.post('/twilio/status', async (req, res) => {
  const params = signedTwilioParams(req, res);
  if (!params) return undefined;

  try {
    await handleTwilioStatus(params);
  } catch (err) {
    console.error('[whatsapp] Twilio status callback failed:', err.message);
    return res.status(500).json({ message: 'Status callback failed' });
  }
  return res.status(200).end();
});

module.exports = router;
