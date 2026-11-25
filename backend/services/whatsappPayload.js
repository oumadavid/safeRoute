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
          text: message.type === 'text' ? clip(message.text && message.text.body) : '',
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
