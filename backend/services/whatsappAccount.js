/**
 * A signed-in user's WhatsApp connection, as the app sees it: connect (issue a LINK code), status,
 * the on/off setting, and disconnect. The rules themselves stay in whatsappConsent/whatsappOutbound.
 */
const User = require('../models/User');
const WhatsAppIdentity = require('../models/WhatsAppIdentity');
const WhatsAppLinkCode = require('../models/WhatsAppLinkCode');
const { getProvider } = require('./whatsappService');
const { normalizePhone } = require('./whatsappPhone');
const { optIn, optOut } = require('./whatsappConsent');
const { issueCode } = require('./whatsappLinking');
const { windowOpen } = require('./whatsappIdentity');

class WhatsAppNotLinkedError extends Error {}

/** The number people message: the Twilio sender, or the configured display number for Meta. */
function botNumber() {
  const raw = getProvider() === 'twilio' ? process.env.TWILIO_WHATSAPP_FROM : process.env.WHATSAPP_SANDBOX_NUMBER;
  const digits = normalizePhone(raw);
  return digits || null;
}

/** What the app shows for a code: the command to send and a wa.me link that pre-fills it. */
function linkInstructions(code, expiresAt) {
  const command = `LINK ${code}`;
  const number = botNumber();
  return {
    code,
    command,
    expiresAt,
    botNumber: number ? `+${number}` : null,
    waLink: number ? `https://wa.me/${number}?text=${encodeURIComponent(command)}` : null,
  };
}

async function startUserLink(userId) {
  const { code, expiresAt } = await issueCode({ purpose: 'user', userId });
  return linkInstructions(code, expiresAt);
}

async function getUserStatus(userId) {
  const [identity, user, pending] = await Promise.all([
    WhatsAppIdentity.findOne({ userId }).lean(),
    User.findById(userId).select('notificationSettings').lean(),
    WhatsAppLinkCode.findOne({ userId, purpose: 'user', state: 'open', expiresAt: { $gt: new Date() } }).select('expiresAt').lean(),
  ]);
  return {
    linked: Boolean(identity),
    optIn: identity ? { status: identity.optIn.status, at: identity.optIn.at || null, source: identity.optIn.source || null } : null,
    profileName: identity ? identity.profileName || null : null,
    phoneKnown: Boolean(identity && identity.phone),
    windowOpen: identity ? windowOpen(identity) : false,
    enabled: Boolean(user && user.notificationSettings && user.notificationSettings.whatsapp),
    pendingCodeExpiresAt: pending ? pending.expiresAt : null,
    botNumber: botNumber() ? `+${botNumber()}` : null,
  };
}

/**
 * The app toggle. On needs a linked WhatsApp and records an opt-in from the app; off records an
 * opt-out from the app (the person then receives nothing on WhatsApp). Throws WhatsAppNotLinkedError.
 */
async function setUserWhatsApp(userId, enabled) {
  const identity = await WhatsAppIdentity.findOne({ userId }).lean();
  if (!identity) {
    if (enabled) throw new WhatsAppNotLinkedError('Connect WhatsApp before turning it on.');
    await User.updateOne({ _id: userId }, { $set: { 'notificationSettings.whatsapp': false } });
    return;
  }
  if (enabled) await optIn(identity._id, { source: 'app' });
  else await optOut(identity._id, { source: 'app' });
  // Mirror even when the status did not change (e.g. already opted in from WhatsApp).
  await User.updateOne({ _id: userId }, { $set: { 'notificationSettings.whatsapp': Boolean(enabled) } });
}

/** Disconnect: the WhatsApp stays a person with its own consent, but no longer belongs to this account. */
async function unlinkUser(userId) {
  await WhatsAppIdentity.updateMany({ userId }, { $unset: { userId: 1 } });
  await WhatsAppLinkCode.updateMany({ userId, purpose: 'user', state: 'open' }, { $set: { state: 'revoked', revokedAt: new Date() } });
  await User.updateOne({ _id: userId }, { $set: { 'notificationSettings.whatsapp': false } });
}

module.exports = {
  WhatsAppNotLinkedError,
  botNumber,
  getUserStatus,
  linkInstructions,
  setUserWhatsApp,
  startUserLink,
  unlinkUser,
};
