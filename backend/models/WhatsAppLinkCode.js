const mongoose = require('mongoose');

/**
 * A one-time code that links a WhatsApp identity to a SafeRoute user or to one saved contact.
 * Only a SHA-256 of the code is stored. A code is `open` until it is used, revoked or expires.
 * Expired open codes are deleted by the TTL index; used and revoked codes are kept, so a code that
 * was ever used can never match again.
 */
const whatsAppLinkCodeSchema = new mongoose.Schema({
  codeHash: { type: String, required: true },
  purpose: { type: String, enum: ['user', 'contact'], required: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  contactId: { type: mongoose.Schema.Types.ObjectId, ref: 'Contact' },
  state: { type: String, enum: ['open', 'used', 'revoked'], default: 'open' },
  expiresAt: { type: Date, required: true },
  usedAt: { type: Date },
  usedByIdentityId: { type: mongoose.Schema.Types.ObjectId, ref: 'WhatsAppIdentity' },
  // The provider message that used it, so a retried webhook gets the same result.
  usedByMessageId: { type: String, maxlength: 140 },
  revokedAt: { type: Date },
}, { timestamps: true });

whatsAppLinkCodeSchema.index({ codeHash: 1 }, { unique: true });
whatsAppLinkCodeSchema.index({ userId: 1, purpose: 1, state: 1 });
whatsAppLinkCodeSchema.index({ contactId: 1, state: 1 });
whatsAppLinkCodeSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0, partialFilterExpression: { state: 'open' } });

module.exports = mongoose.model('WhatsAppLinkCode', whatsAppLinkCodeSchema);
