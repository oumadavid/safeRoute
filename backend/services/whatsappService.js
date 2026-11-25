const axios = require('axios');
const { twilioPublicUrl } = require('./twilioSignature');
const { isBsuid, normalizePhone, twilioAddress } = require('./whatsappPhone');

// Where Twilio posts delivery updates; must match the route in routes/whatsapp.js.
const TWILIO_STATUS_PATH = '/api/whatsapp/twilio/status';

const ACK = 'SafeRoute received this. No commands are available on this number yet.';

const PROVIDERS = ['meta', 'twilio'];

/**
 * The provider that sends and receives WhatsApp messages, from WHATSAPP_PROVIDER.
 * Unset means `meta`. An unrecognised value returns null, so nothing is sent.
 */
function getProvider() {
  const value = String(process.env.WHATSAPP_PROVIDER || 'meta').trim().toLowerCase();
  return PROVIDERS.includes(value) ? value : null;
}

function providerReady(provider) {
  if (provider === 'meta') {
    return Boolean(
      process.env.WHATSAPP_TOKEN
      && process.env.WHATSAPP_PHONE_NUMBER_ID
      && process.env.WHATSAPP_APP_SECRET
      && process.env.WHATSAPP_VERIFY_TOKEN
    );
  }
  if (provider === 'twilio') {
    return Boolean(
      process.env.TWILIO_ACCOUNT_SID
      && process.env.TWILIO_AUTH_TOKEN
      && process.env.TWILIO_WHATSAPP_FROM
      && process.env.TWILIO_WEBHOOK_URL
    );
  }
  return false;
}

function channelStatus() {
  const provider = getProvider();
  return {
    status: providerReady(provider) ? 'ok' : 'unconfigured',
    provider: provider || `unknown (${String(process.env.WHATSAPP_PROVIDER).slice(0, 20)})`,
    sandboxNumber: process.env.WHATSAPP_SANDBOX_NUMBER || null,
  };
}

/**
 * Turn an axios failure into one line that keeps Meta's own error, e.g.
 * `Meta 400: <message from Meta> [code <n>, subcode <n>] - <details> (fbtrace <id>)`.
 * Only the response body is used; request headers (and the token) are never included.
 */
function describeGraphError(err) {
  const status = err && err.response && err.response.status;
  const metaError = err && err.response && err.response.data && err.response.data.error;
  if (metaError && typeof metaError === 'object') {
    const parts = [`Meta ${status || 'error'}: ${metaError.message || 'unknown error'}`];
    const codes = [
      metaError.code !== undefined ? `code ${metaError.code}` : '',
      metaError.error_subcode !== undefined ? `subcode ${metaError.error_subcode}` : '',
    ].filter(Boolean);
    if (codes.length) parts.push(`[${codes.join(', ')}]`);
    const details = metaError.error_data && metaError.error_data.details;
    if (details) parts.push(`- ${details}`);
    if (metaError.fbtrace_id) parts.push(`(fbtrace ${metaError.fbtrace_id})`);
    return parts.join(' ');
  }
  if (status) return `Meta ${status}: ${JSON.stringify((err.response && err.response.data) || '').slice(0, 200)}`;
  return `WhatsApp send failed: ${(err && err.message) || 'unknown error'}`;
}

/** Meta Cloud API: one Graph API call with the given message fields (`type` plus its object). */
async function metaPost(to, message) {
  const token = process.env.WHATSAPP_TOKEN;
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  const version = process.env.WHATSAPP_GRAPH_VERSION || 'v21.0';
  if (!token || !phoneNumberId) {
    throw new Error('WhatsApp is not configured (WHATSAPP_TOKEN / WHATSAPP_PHONE_NUMBER_ID).');
  }

  if (isBsuid(to)) {
    throw new Error('WhatsApp recipient is a Twilio BSUID, not a phone number; it cannot be sent through Meta.');
  }
  const recipient = normalizePhone(to);
  if (!recipient) throw new Error('WhatsApp recipient is missing.');

  let response;
  try {
    response = await axios.post(
      `https://graph.facebook.com/${version}/${phoneNumberId}/messages`,
      {
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: recipient,
        ...message,
      },
      {
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        timeout: 15000,
      }
    );
  } catch (err) {
    throw new Error(describeGraphError(err));
  }

  const providerId = response.data && response.data.messages && response.data.messages[0]
    && response.data.messages[0].id;
  if (!providerId) throw new Error('WhatsApp send returned no message id.');
  return { providerId: String(providerId) };
}

/**
 * Same one-line shape as describeGraphError, e.g.
 * `Twilio 400: <message from Twilio> [code <n>] - <more_info url>`.
 * Only the response body is used; the request (and its Basic auth) is never included.
 */
function describeTwilioError(err) {
  const status = err && err.response && err.response.status;
  const data = err && err.response && err.response.data;
  if (data && typeof data === 'object' && (data.message || data.code !== undefined)) {
    const parts = [`Twilio ${status || data.status || 'error'}: ${data.message || 'unknown error'}`];
    if (data.code !== undefined && data.code !== null) parts.push(`[code ${data.code}]`);
    if (data.more_info) parts.push(`- ${data.more_info}`);
    return parts.join(' ');
  }
  if (status) return `Twilio ${status}: ${JSON.stringify(data || '').slice(0, 200)}`;
  return `WhatsApp send failed: ${(err && err.message) || 'unknown error'}`;
}

/** Twilio Messages API: one REST call with the given form fields. Both numbers carry `whatsapp:`. */
async function twilioPost(to, fields) {
  const accountSid = process.env.TWILIO_ACCOUNT_SID;
  const authToken = process.env.TWILIO_AUTH_TOKEN;
  const from = twilioAddress(process.env.TWILIO_WHATSAPP_FROM);
  if (!accountSid || !authToken || !from) {
    throw new Error('WhatsApp is not configured (TWILIO_ACCOUNT_SID / TWILIO_AUTH_TOKEN / TWILIO_WHATSAPP_FROM).');
  }

  const recipient = twilioAddress(to);
  if (!recipient) throw new Error('WhatsApp recipient is missing.');

  const form = new URLSearchParams({ To: recipient, From: from, ...fields });
  const statusCallback = twilioPublicUrl(process.env.TWILIO_WEBHOOK_URL, TWILIO_STATUS_PATH);
  if (statusCallback) form.set('StatusCallback', statusCallback);

  let response;
  try {
    response = await axios.post(
      `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(accountSid)}/Messages.json`,
      form,
      {
        auth: { username: accountSid, password: authToken },
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        timeout: 15000,
      }
    );
  } catch (err) {
    throw new Error(describeTwilioError(err));
  }

  const providerId = response.data && response.data.sid;
  if (!providerId) throw new Error('WhatsApp send returned no message id.');
  return { providerId: String(providerId) };
}

function requireProvider() {
  const provider = getProvider();
  if (!provider) throw new Error(`Unknown WHATSAPP_PROVIDER (expected ${PROVIDERS.join(' or ')}).`);
  return provider;
}

/**
 * Raw provider call for free-form text, with no opt-in or window check. Only whatsappOutbound,
 * and the inbound reply path after its own check, may call it. Returns `{ providerId }`.
 */
async function sendText(to, body) {
  const provider = requireProvider();
  if (provider === 'meta') {
    return metaPost(to, { type: 'text', text: { preview_url: false, body: String(body || '') } });
  }
  return twilioPost(to, { Body: String(body || '') });
}

/**
 * Raw provider call for an approved template, with no opt-in check. Only whatsappOutbound may
 * call it. `config` comes from whatsappTemplates.templateConfig; `values` are the ordered variables.
 */
async function sendTemplate(to, config, values = []) {
  const provider = requireProvider();
  if (provider === 'meta') {
    return metaPost(to, {
      type: 'template',
      template: {
        name: config.name,
        language: { code: config.language },
        components: values.length
          ? [{ type: 'body', parameters: values.map((text) => ({ type: 'text', text })) }]
          : [],
      },
    });
  }
  const variables = Object.fromEntries(values.map((value, i) => [String(i + 1), value]));
  return twilioPost(to, { ContentSid: config.contentSid, ContentVariables: JSON.stringify(variables) });
}

module.exports = {
  ACK,
  channelStatus,
  describeGraphError,
  describeTwilioError,
  getProvider,
  twilioAddress,
  sendTemplate,
  sendText,
};
