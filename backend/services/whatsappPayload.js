const { normalizePhone } = require('./whatsappPhone');

function clip(text) {
  const value = String(text || '').replace(/\s+/g, ' ').trim();
  if (!value) return '';
  if (value.length <= 400) return value;
  return `${value.slice(0, 397)}...`;
}

function summarizeMessage(message) {
  if (!message || typeof message !== 'object') return '[unknown]';
  if (message.type === 'text') return clip(message.text && message.text.body) || '[text]';
  if (message.type === 'button') return clip(message.button && message.button.text) || '[button]';
  if (message.type === 'interactive') {
    const interactive = message.interactive || {};
    const title = (interactive.button_reply && interactive.button_reply.title)
      || (interactive.list_reply && interactive.list_reply.title);
    return clip(title) || '[interactive]';
  }
  const type = String(message.type || 'unknown').slice(0, 40);
  return `[${type}]`;
}

/** Media on a Meta message: { provider, id, contentType } (the URL is fetched later with the token). */
function metaMedia(message) {
  const part = (message.type === 'image' && message.image) || (message.type === 'audio' && message.audio)
    || (message.type === 'document' && message.document) || (message.type === 'video' && message.video)
    || (message.type === 'sticker' && message.sticker);
  if (!part || !part.id) return [];
  return [{ provider: 'meta', id: String(part.id), contentType: String(part.mime_type || '') }];
}

function metaLocation(message) {
  if (message.type !== 'location' || !message.location) return undefined;
  const lat = Number(message.location.latitude);
  const lng = Number(message.location.longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return undefined;
  return { lat, lng };
}

/** Text, or the caption of a photo or document. */
function metaText(message) {
  if (message.type === 'text') return clip(message.text && message.text.body);
  const part = message[message.type];
  return part && part.caption ? clip(part.caption) : '';
}

function readWebhook(payload) {
  const messages = [];
  const statuses = [];
  const entries = Array.isArray(payload && payload.entry) ? payload.entry : [];

  entries.forEach((entry) => {
    const changes = Array.isArray(entry && entry.changes) ? entry.changes : [];
    changes.forEach((change) => {
      const value = (change && change.value) || {};
      (value.messages || []).forEach((message) => {
        if (!message || !message.id || !message.from) return;
        const from = normalizePhone(message.from);
        if (!from) return;
        const contact = (Array.isArray(value.contacts) ? value.contacts : [])
          .find((c) => c && normalizePhone(c.wa_id) === from);
        const profileName = contact && contact.profile && contact.profile.name;
        messages.push({
          id: String(message.id),
          from,
          summary: summarizeMessage(message),
          text: metaText(message),
          media: metaMedia(message),
          location: metaLocation(message),
          timestamp: message.timestamp,
          // Meta identities are keyed on the phone; Meta's BSUID field is not read yet.
          sender: {
            provider: 'meta',
            phone: from,
            profileName: profileName ? clip(profileName).slice(0, 80) : undefined,
          },
        });
      });
      (value.statuses || []).forEach((status) => {
        if (!status || !status.id || !status.status) return;
        const firstError = Array.isArray(status.errors) ? status.errors[0] : null;
        statuses.push({
          id: String(status.id),
          status: String(status.status).slice(0, 40),
          timestamp: status.timestamp,
          error: firstError ? (firstError.title || firstError.message || '') : '',
        });
      });
    });
  });

  return { messages, statuses };
}

module.exports = {
  clip,
  readWebhook,
  summarizeMessage,
};
