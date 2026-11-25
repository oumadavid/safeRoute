/**
 * Opt-in and opt-out for a WhatsApp identity. The identity's optIn is what the outbound service
 * checks; consentLog keeps every change with the time, source and exact wording.
 * A linked user's notificationSettings.whatsapp mirrors the identity's opt-in.
 */
const crypto = require('crypto');
const WhatsAppIdentity = require('../models/WhatsAppIdentity');
const User = require('../models/User');
const { OPT_IN_TERMS, WORDING_VERSION, replies } = require('./whatsappWording');

async function mirrorUserSetting(identity, enabled) {
  if (!identity || !identity.userId) return;
  await User.updateOne({ _id: identity.userId }, { $set: { 'notificationSettings.whatsapp': enabled } });
}

/**
 * Record an opt-in or opt-out. `messageId` (the provider message that carried the command) makes a
 * retried webhook a no-op; app changes pass none and always apply.
 * Returns `{ identity, changed }`; `changed` is false when the status was already the target.
 */
async function setConsent(identityId, { action, source, messageId, at = new Date() }) {
  const status = action === 'opt_in' ? 'opted_in' : 'opted_out';
  const wording = action === 'opt_in' ? OPT_IN_TERMS : replies.optedOut;
  const eventId = messageId || `app:${crypto.randomUUID()}`;

  const current = await WhatsAppIdentity.findById(identityId).lean();
  if (!current) throw new Error('WhatsApp identity not found');
  if (current.optIn && current.optIn.status === status) return { identity: current, changed: false };

  const updated = await WhatsAppIdentity.findOneAndUpdate(
    // Skip if this message was already applied (retried webhook).
    { _id: identityId, 'consentLog.messageId': { $ne: eventId } },
    {
      $set: { optIn: { status, at, source, wording, wordingVersion: WORDING_VERSION } },
      $push: { consentLog: { action, at, source, wording, wordingVersion: WORDING_VERSION, messageId: eventId } },
    },
    { new: true }
  ).lean();

  const identity = updated || await WhatsAppIdentity.findById(identityId).lean();
  if (updated) await mirrorUserSetting(identity, status === 'opted_in');
  return { identity, changed: Boolean(updated) };
}

const optIn = (identityId, opts) => setConsent(identityId, { ...opts, action: 'opt_in' });
const optOut = (identityId, opts) => setConsent(identityId, { ...opts, action: 'opt_out' });

module.exports = {
  optIn,
  optOut,
};
