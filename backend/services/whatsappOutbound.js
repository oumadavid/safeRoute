/**
 * The one outbound WhatsApp service. Every message SafeRoute starts goes through sendWhatsApp, and
 * the inbound reply path asks decideSend before it claims a reply. The rules live here, not in callers:
 *
 *   kind                 needs opt-in   needs the 24-hour window   opted_out person
 *   command_reply        no             yes                        refused
 *   stop_confirmation    no             yes                        allowed (the only thing they get)
 *   message (free-form)  yes            yes                        refused
 *   template             yes            no                         refused
 *
 * A command reply answers the person's own command, so it is exempt from opt-in but not from the window.
 * Refusals are written to the message log with the reason and nothing is sent.
 */
const WhatsAppMessage = require('../models/WhatsAppMessage');
const { getProvider, sendTemplate, sendText } = require('./whatsappService');
const { sendAddress, windowOpen } = require('./whatsappIdentity');
const { templateConfig, templateSummary, templateValues } = require('./whatsappTemplates');

const KINDS = ['command_reply', 'stop_confirmation', 'message', 'template'];

/**
 * Whether `identity` may receive a message of `kind` now.
 * Returns `{ ok: true }` or `{ ok: false, reason }`; reason is one of
 * `unknown_recipient`, `unknown_kind`, `opted_out`, `not_opted_in`, `outside_window`, `template_not_configured`.
 */
function decideSend(identity, { kind, templateKey, now = new Date(), provider = getProvider() } = {}) {
  if (!identity) return { ok: false, reason: 'unknown_recipient' };
  if (!KINDS.includes(kind)) return { ok: false, reason: 'unknown_kind' };
  const status = (identity.optIn && identity.optIn.status) || 'none';

  if (status === 'opted_out' && kind !== 'stop_confirmation') return { ok: false, reason: 'opted_out' };
  if ((kind === 'message' || kind === 'template') && status !== 'opted_in') return { ok: false, reason: 'not_opted_in' };
  if (kind === 'template') {
    return templateConfig(templateKey, provider) ? { ok: true } : { ok: false, reason: 'template_not_configured' };
  }
  if (!windowOpen(identity, now)) return { ok: false, reason: 'outside_window' };
  return { ok: true };
}

/**
 * Send to a WhatsApp identity, or refuse. Always writes one outbound row.
 * Free-form: `{ identity, kind, body }`. Template: `{ identity, kind: 'template', templateKey, variables }`.
 * Returns `{ status: 'sent', providerId, rowId }`, `{ status: 'refused', reason, rowId }`,
 * or `{ status: 'failed', error, rowId }`. Never throws for a provider failure.
 */
async function sendWhatsApp({ identity, kind, body, templateKey, variables, now = new Date() }) {
  const decision = decideSend(identity, { kind, templateKey, now });
  const address = sendAddress(identity);
  const summary = kind === 'template' ? templateSummary(templateKey, variables) : String(body || '').slice(0, 400);
  const base = {
    direction: 'outbound',
    phone: address || 'unknown',
    bodySummary: summary,
    identityId: identity ? identity._id : undefined,
    kind,
  };

  if (!decision.ok) {
    const row = await WhatsAppMessage.create({ ...base, status: 'refused', error: decision.reason });
    console.warn(`[whatsapp] refused ${kind} send: ${decision.reason}`);
    return { status: 'refused', reason: decision.reason, rowId: row._id };
  }

  const row = await WhatsAppMessage.create({ ...base, status: 'pending' });
  try {
    const result = kind === 'template'
      ? await sendTemplate(address, templateConfig(templateKey, getProvider()), templateValues(templateKey, variables))
      : await sendText(address, body);
    await WhatsAppMessage.updateOne(
      { _id: row._id, status: 'pending' },
      { $set: { providerId: result.providerId, status: 'sent' } }
    );
    return { status: 'sent', providerId: result.providerId, rowId: row._id };
  } catch (err) {
    const error = String((err && err.message) || 'send failed').slice(0, 300);
    await WhatsAppMessage.updateOne({ _id: row._id }, { $set: { status: 'failed', error } });
    console.error('[whatsapp] outbound failed:', error);
    return { status: 'failed', error, rowId: row._id };
  }
}

module.exports = {
  KINDS,
  decideSend,
  sendWhatsApp,
};
