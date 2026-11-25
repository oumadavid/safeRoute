/**
 * Linking a WhatsApp identity to a SafeRoute user or to one saved contact, with a one-time code.
 *
 * The app issues a code; the person sends `LINK <code>` from WhatsApp. That proves they control the
 * chat and gives us their BSUID in the same step, which matters because WhatsApp often does not share
 * the phone number. Codes are 8 characters, stored only as SHA-256, single use, and expire
 * (15 minutes for a user, 7 days for a contact invite). Issuing a new code revokes the old open one.
 *
 * Failed attempts are rate-limited per BSUID, per sending address and globally. Every refusal looks
 * the same to the sender.
 */
const crypto = require('crypto');
const Contact = require('../models/Contact');
const User = require('../models/User');
const WhatsAppIdentity = require('../models/WhatsAppIdentity');
const WhatsAppLinkAttempt = require('../models/WhatsAppLinkAttempt');
const WhatsAppLinkCode = require('../models/WhatsAppLinkCode');
const { optIn } = require('./whatsappConsent');

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O, 1/I
const CODE_LENGTH = 8;
const LIFETIME_MS = { user: 15 * 60 * 1000, contact: 7 * 24 * 60 * 60 * 1000 };

const LIMIT_WINDOW_MS = 15 * 60 * 1000;
const LIMITS = { sender: 5, global: 100 };
const ISSUE_LIMIT_PER_HOUR = 10;

function normalizeCode(code) {
  return String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function hashCode(code) {
  return crypto.createHash('sha256').update(normalizeCode(code)).digest('hex');
}

function newCode() {
  let code = '';
  for (let i = 0; i < CODE_LENGTH; i += 1) code += CODE_ALPHABET[crypto.randomInt(CODE_ALPHABET.length)];
  return code;
}

class LinkIssueLimitError extends Error {}

/**
 * Issue a code for `purpose` ('user' or 'contact'). Revokes the previous open code for the same
 * user (or contact). Returns `{ code, expiresAt }`; the plain code is never stored.
 */
async function issueCode({ purpose, userId, contactId, now = new Date() }) {
  const recent = await WhatsAppLinkCode.countDocuments({ userId, createdAt: { $gt: new Date(now.getTime() - 60 * 60 * 1000) } });
  if (recent >= ISSUE_LIMIT_PER_HOUR) throw new LinkIssueLimitError('Too many WhatsApp codes requested. Try again later.');

  const scope = purpose === 'contact' ? { contactId, purpose } : { userId, purpose };
  await WhatsAppLinkCode.updateMany({ ...scope, state: 'open' }, { $set: { state: 'revoked', revokedAt: now } });

  const expiresAt = new Date(now.getTime() + LIFETIME_MS[purpose]);
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const code = newCode();
    try {
      await WhatsAppLinkCode.create({ codeHash: hashCode(code), purpose, userId, contactId, expiresAt });
      return { code, expiresAt };
    } catch (err) {
      if (!(err && err.code === 11000)) throw err; // a code that has existed before: draw again
    }
  }
  throw new Error('Could not issue a WhatsApp code');
}

/** Revoke every open code for a contact (used when the contact is unlinked or deleted). */
async function revokeContactCodes(contactId, now = new Date()) {
  await WhatsAppLinkCode.updateMany({ contactId, state: 'open' }, { $set: { state: 'revoked', revokedAt: now } });
}

function attemptKeys(identity, from) {
  const keys = ['global'];
  if (identity && identity.bsuid) keys.push(`bsuid:${identity.bsuid}`);
  if (identity && identity.phone) keys.push(`phone:${identity.phone}`);
  if (from) keys.push(`from:${from}`);
  return keys;
}

async function isRateLimited(keys, now) {
  const since = new Date(now.getTime() - LIMIT_WINDOW_MS);
  for (const key of keys) {
    const limit = key === 'global' ? LIMITS.global : LIMITS.sender;
    if ((await WhatsAppLinkAttempt.countDocuments({ key, at: { $gt: since } })) >= limit) return true;
  }
  return false;
}

async function recordFailure(keys, now) {
  await WhatsAppLinkAttempt.insertMany(keys.map((key) => ({ key, at: now })));
}

/**
 * Use `code` for `identity`, sent in provider message `messageId` from address `from`.
 * Returns `{ ok: true, purpose, user, contact, identity }` or `{ ok: false }` (never says why).
 */
async function consumeCode({ identity, code, messageId, from, now = new Date() }) {
  const keys = attemptKeys(identity, from);
  const normalized = normalizeCode(code);

  // A retried webhook for a LINK that already worked gets the same answer, even if now limited.
  const codeHash = normalized ? hashCode(normalized) : null;
  const previous = codeHash && await WhatsAppLinkCode.findOne({ codeHash, usedByMessageId: messageId }).lean();
  if (previous) return finishLink(previous, identity, { messageId, now, apply: false });

  if (await isRateLimited(keys, now)) {
    console.warn('[whatsapp] LINK refused: rate limited');
    return { ok: false };
  }

  if (normalized.length !== CODE_LENGTH) {
    await recordFailure(keys, now);
    return { ok: false };
  }

  const used = await WhatsAppLinkCode.findOneAndUpdate(
    { codeHash, state: 'open', expiresAt: { $gt: now } },
    { $set: { state: 'used', usedAt: now, usedByIdentityId: identity._id, usedByMessageId: messageId } },
    { new: true }
  ).lean();
  if (!used) {
    await recordFailure(keys, now);
    return { ok: false };
  }
  const result = await finishLink(used, identity, { messageId, now, apply: true });
  if (!result.ok) await recordFailure(keys, now);
  return result;
}

async function finishLink(code, identity, { messageId, now, apply }) {
  const user = await User.findById(code.userId).select('_id firstName phone').lean();
  if (!user) return { ok: false };

  if (code.purpose === 'contact') {
    const contact = await Contact.findOne({ _id: code.contactId, userId: String(code.userId) }).lean();
    if (!contact) return { ok: false }; // contact deleted after the invite
    if (apply) {
      await Contact.updateOne({ _id: contact._id }, { $set: { whatsAppIdentityId: identity._id, whatsAppLinkedAt: now } });
    }
    const consent = await optIn(identity._id, { source: 'whatsapp', messageId, at: now });
    return { ok: true, purpose: 'contact', user, contact, identity: consent.identity };
  }

  if (apply) {
    // One WhatsApp per user, one user per WhatsApp: clear the user's previous link first.
    const previous = await WhatsAppIdentity.find({ userId: user._id, _id: { $ne: identity._id } }).select('_id').lean();
    if (previous.length) {
      await WhatsAppIdentity.updateMany({ _id: { $in: previous.map((p) => p._id) } }, { $unset: { userId: 1 } });
    }
    if (identity.userId && String(identity.userId) !== String(user._id)) {
      await User.updateOne({ _id: identity.userId }, { $set: { 'notificationSettings.whatsapp': false } });
    }
    await WhatsAppIdentity.updateOne({ _id: identity._id }, { $set: { userId: user._id } });
    // Fill User.phone only when WhatsApp shared a phone and the account has none.
    if (identity.phone && !user.phone) await User.updateOne({ _id: user._id }, { $set: { phone: `+${identity.phone}` } });
  }
  const consent = await optIn(identity._id, { source: 'whatsapp', messageId, at: now });
  // A user who was already opted in still needs the setting switched on for this account.
  await User.updateOne({ _id: user._id }, { $set: { 'notificationSettings.whatsapp': consent.identity.optIn.status === 'opted_in' } });
  return { ok: true, purpose: 'user', user, identity: consent.identity };
}

module.exports = {
  CODE_LENGTH,
  LIFETIME_MS,
  LIMITS,
  LinkIssueLimitError,
  consumeCode,
  hashCode,
  issueCode,
  normalizeCode,
  revokeContactCodes,
};
