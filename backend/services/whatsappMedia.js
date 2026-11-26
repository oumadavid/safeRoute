/**
 * Download a photo or voice note someone sent on WhatsApp (Sprint 6), as a Buffer.
 *   Twilio: MediaUrl from the signed webhook, fetched with the Account SID and Auth Token.
 *   Meta:   the media id → a short-lived URL from the Graph API → the file, both with the access token.
 * Only the providers' own hosts are fetched, so a crafted URL cannot make the server fetch anything else.
 * Errors carry `reason`: 'too_big' (over maxBytes) or 'download_failed'.
 */
const axios = require('axios');
const config = require('../config/incidentIntake');

const TWILIO_MEDIA = /^https:\/\/api\.twilio\.com\/2010-04-01\/Accounts\/[A-Za-z0-9]+\/Messages\/[A-Za-z0-9]+\/Media\/[A-Za-z0-9]+$/;

function failure(err) {
  const tooBig = /maxContentLength/i.test(String(err && err.message));
  const out = new Error(tooBig ? 'file is too big' : `download failed: ${String(err && err.message).slice(0, 200)}`);
  out.reason = tooBig ? 'too_big' : 'download_failed';
  return out;
}

const binary = (maxBytes) => ({
  responseType: 'arraybuffer',
  maxContentLength: maxBytes,
  maxBodyLength: maxBytes,
  timeout: config.DOWNLOAD_TIMEOUT_MS,
  maxRedirects: 5,
});

async function fromTwilio(item, maxBytes) {
  if (!TWILIO_MEDIA.test(String(item.url || ''))) throw Object.assign(new Error('not a Twilio media URL'), { reason: 'download_failed' });
  const res = await axios.get(item.url, {
    ...binary(maxBytes),
    auth: { username: process.env.TWILIO_ACCOUNT_SID || '', password: process.env.TWILIO_AUTH_TOKEN || '' },
  });
  return Buffer.from(res.data);
}

async function fromMeta(item, maxBytes) {
  if (!/^\w{1,64}$/.test(String(item.id || ''))) throw Object.assign(new Error('bad media id'), { reason: 'download_failed' });
  const version = process.env.WHATSAPP_GRAPH_VERSION || 'v21.0';
  const headers = { Authorization: `Bearer ${process.env.WHATSAPP_TOKEN || ''}` };
  const meta = await axios.get(`https://graph.facebook.com/${version}/${item.id}`, { headers, timeout: config.DOWNLOAD_TIMEOUT_MS });
  const url = meta.data && meta.data.url;
  let host = '';
  try { host = new URL(url).hostname; } catch { /* invalid */ }
  if (!/(^|\.)(fbsbx\.com|facebook\.com|whatsapp\.net)$/.test(host)) throw Object.assign(new Error('unexpected media host'), { reason: 'download_failed' });
  const res = await axios.get(url, { ...binary(maxBytes), headers });
  return Buffer.from(res.data);
}

/** Download `item` ({ provider, url | id }) up to `maxBytes`. */
async function download(item, maxBytes) {
  try {
    if (item.provider === 'twilio') return await fromTwilio(item, maxBytes);
    if (item.provider === 'meta') return await fromMeta(item, maxBytes);
    throw new Error(`unknown provider ${item.provider}`);
  } catch (err) {
    if (err && err.reason) throw err;
    throw failure(err);
  }
}

module.exports = {
  download,
};
