const { clip } = require('./whatsappPayload');
const { isBsuid, normalizeSender } = require('./whatsappPhone');

/** First form value when a field was repeated. */
function field(params, name) {
  const value = params && params[name];
  return Array.isArray(value) ? value[0] : value;
}

function mediaPlaceholder(contentType) {
  const type = String(contentType || '').toLowerCase();
  if (type.startsWith('image/')) return '[image]';
  if (type.startsWith('audio/')) return '[audio]';
  if (type.startsWith('video/')) return '[video]';
  return '[document]';
}

/** Same rules as the Meta summary: text when there is text, otherwise a placeholder. */
function summarizeTwilioMessage(params) {
  const text = clip(field(params, 'Body'));
  if (text) return text;
  const button = clip(field(params, 'ButtonText'));
  if (button) return button;
  if (Number(field(params, 'NumMedia')) > 0) return mediaPlaceholder(field(params, 'MediaContentType0'));
  if (field(params, 'Latitude') !== undefined) return '[location]';
  return '[unknown]';
}

/** Media items on a Twilio message: { provider, url, contentType } (downloaded later with the Auth Token). */
function twilioMedia(params) {
  const count = Math.min(Number(field(params, 'NumMedia')) || 0, 10);
  const media = [];
  for (let i = 0; i < count; i += 1) {
    const url = field(params, `MediaUrl${i}`);
    if (url) media.push({ provider: 'twilio', url: String(url), contentType: String(field(params, `MediaContentType${i}`) || '') });
  }
  return media;
}

/** A shared location pin, or undefined. */
function twilioLocation(params) {
  const lat = Number(field(params, 'Latitude'));
  const lng = Number(field(params, 'Longitude'));
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return undefined;
  return { lat, lng };
}

/**
 * One Twilio inbound message webhook → the provider-neutral shape used by handleEvents.
 * MessageSid is the provider id. Twilio sends no message timestamp in this webhook.
 */
function readTwilioMessage(params) {
  const id = field(params, 'MessageSid');
  const from = normalizeSender(field(params, 'From'));
  if (id && !from) {
    // The value itself is not logged: it identifies a person.
    console.warn('[whatsapp] Twilio message', String(id).slice(0, 40), 'has a From that is neither a phone number nor a BSUID; not stored');
  }
  if (!id || !from) return { messages: [], statuses: [] };

  // ExternalUserId carries the BSUID on every message; From carries the phone when WhatsApp shares it.
  const external = normalizeSender(field(params, 'ExternalUserId'));
  const bsuid = isBsuid(external) ? external : (isBsuid(from) ? from : undefined);
  const phone = isBsuid(from) ? undefined : from;

  return {
    messages: [{
      id: String(id),
      from,
      summary: summarizeTwilioMessage(params),
      text: clip(field(params, 'Body')),
      media: twilioMedia(params),
      location: twilioLocation(params),
      timestamp: undefined,
      sender: {
        provider: 'twilio',
        bsuid,
        phone,
        profileName: clip(field(params, 'ProfileName')).slice(0, 80) || undefined,
      },
    }],
    statuses: [],
  };
}

// Twilio MessageStatus → WhatsAppMessage status. Pre-send states map to null and are skipped:
// SafeRoute marks a row `sent` once Twilio accepts it. Anything else passes through unchanged,
// so applyStatus logs and ignores it as unknown.
const TWILIO_STATUS = {
  queued: null,
  accepted: null,
  scheduled: null,
  sending: null,
  sent: 'sent',
  delivered: 'delivered',
  read: 'read',
  failed: 'failed',
  undelivered: 'failed',
  canceled: 'failed',
};

/** One Twilio status callback → the provider-neutral shape used by handleEvents. */
function readTwilioStatus(params) {
  const id = field(params, 'MessageSid');
  const raw = String(field(params, 'MessageStatus') || '').trim().toLowerCase().slice(0, 40);
  if (!id || !raw) return { messages: [], statuses: [] };

  const mapped = Object.prototype.hasOwnProperty.call(TWILIO_STATUS, raw) ? TWILIO_STATUS[raw] : raw;
  if (mapped === null) return { messages: [], statuses: [] };

  let error = '';
  if (mapped === 'failed') {
    const code = field(params, 'ErrorCode');
    const message = field(params, 'ChannelStatusMessage') || field(params, 'ErrorMessage');
    error = `Twilio ${raw}${code ? ` [code ${code}]` : ''}${message ? ` - ${message}` : ''}`;
  }
  return {
    messages: [],
    statuses: [{ id: String(id), status: mapped, timestamp: undefined, error }],
  };
}

module.exports = {
  TWILIO_STATUS,
  readTwilioMessage,
  readTwilioStatus,
  summarizeTwilioMessage,
};
