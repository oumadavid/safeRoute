const { clip } = require('./whatsappPayload');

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

/**
 * One Twilio inbound message webhook → the provider-neutral shape used by handleEvents.
 * MessageSid is the provider id. Twilio sends no message timestamp in this webhook.
 */
function readTwilioMessage(params) {
  const id = field(params, 'MessageSid');
  const from = String(field(params, 'From') || '').replace(/\D/g, '');
  if (!id || !from) return { messages: [], statuses: [] };
  return {
    messages: [{
      id: String(id),
      from,
      summary: summarizeTwilioMessage(params),
      timestamp: undefined,
    }],
    statuses: [],
  };
}

module.exports = {
  readTwilioMessage,
  summarizeTwilioMessage,
};
