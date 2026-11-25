const crypto = require('crypto');
const { safeEqual } = require('./whatsappSignature');

/**
 * Form fields from a raw application/x-www-form-urlencoded body, exactly as Twilio sent them.
 * A name that appears more than once becomes an array. Parsing the raw bytes here (instead of
 * express.urlencoded with `extended: true`) keeps names like `a[b]` flat, which the signature needs.
 */
function formParams(rawBody) {
  const params = {};
  new URLSearchParams(Buffer.isBuffer(rawBody) ? rawBody.toString('utf8') : '').forEach((value, name) => {
    if (!Object.prototype.hasOwnProperty.call(params, name)) params[name] = value;
    else if (Array.isArray(params[name])) params[name].push(value);
    else params[name] = [params[name], value];
  });
  return params;
}

/**
 * Twilio's documented algorithm, matching the official SDK: the full URL, then each parameter
 * name followed by its value, names in case-sensitive sort order (repeated values de-duplicated
 * and sorted), HMAC-SHA1 with the Auth Token, Base64.
 */
function expectedTwilioSignature(authToken, url, params) {
  const data = Object.keys(params || {}).sort().reduce((acc, name) => {
    const value = params[name];
    if (Array.isArray(value)) {
      return acc + Array.from(new Set(value)).sort().map((v) => name + v).join('');
    }
    return acc + name + value;
  }, url);
  return crypto.createHmac('sha1', authToken).update(Buffer.from(data, 'utf-8')).digest('base64');
}

/** The URL as written and with the scheme's default port, like the SDK, since Twilio is inconsistent about the port. */
function urlVariants(url) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return [];
  }
  const withoutPort = new URL(parsed.toString());
  withoutPort.port = '';
  const variants = [withoutPort.toString()];
  if (parsed.port) {
    variants.push(parsed.toString());
  } else {
    const defaultPort = parsed.protocol === 'https:' ? '443' : parsed.protocol === 'http:' ? '80' : '';
    if (defaultPort) {
      // URL drops a default port when it is set, so splice it into the string.
      variants.push(withoutPort.toString().replace(withoutPort.host, `${withoutPort.hostname}:${defaultPort}`));
    }
  }
  return variants;
}

/**
 * The URL Twilio called. Behind Render's proxy the app cannot trust its own host or scheme, so
 * the public origin comes from TWILIO_WEBHOOK_URL and the path and query from the request.
 */
function twilioPublicUrl(baseUrl, originalUrl) {
  const base = String(baseUrl || '').trim().replace(/\/+$/, '');
  if (!base) return '';
  return `${base}${originalUrl || ''}`;
}

function verifyTwilioSignature(authToken, signatureHeader, url, params) {
  if (!authToken || !signatureHeader || !url) return false;
  return urlVariants(url).some((candidate) => (
    safeEqual(signatureHeader, expectedTwilioSignature(authToken, candidate, params))
  ));
}

module.exports = {
  expectedTwilioSignature,
  formParams,
  twilioPublicUrl,
  urlVariants,
  verifyTwilioSignature,
};
