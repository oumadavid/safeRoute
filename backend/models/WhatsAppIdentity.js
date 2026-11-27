const mongoose = require('mongoose');

/**
 * One WhatsApp person, whichever provider they wrote through.
 *
 * Twilio sends a business-scoped user id (BSUID, `ExternalUserId`) on every message and the phone
 * number only when WhatsApp shares it, so the BSUID is the main key and the phone is filled in
 * when it appears. Meta rows are keyed on the phone. A user who changes their phone number gets
 * a new BSUID from WhatsApp, which arrives as a new identity and has to be linked again.
 */
const consentEventSchema = new mongoose.Schema({
  action: { type: String, enum: ['opt_in', 'opt_out'], required: true },
  at: { type: Date, required: true },
  source: { type: String, enum: ['whatsapp', 'app'], required: true },
  // The exact words the person agreed to (or the confirmation they were sent), and their version.
  wording: { type: String, maxlength: 600 },
  wordingVersion: { type: String, maxlength: 40 },
  // The provider message that carried the command, so a retried webhook does not log twice.
  messageId: { type: String, maxlength: 140 },
}, { _id: false });

const whatsAppIdentitySchema = new mongoose.Schema({
  // When this person was told that voice notes go to a transcription provider (Sprint 6, once).
  transcriptionNoticeAt: { type: Date },
  provider: { type: String, enum: ['meta', 'twilio'], required: true },
  bsuid: { type: String, maxlength: 140 },
  // E.164 digits without `+`, as in WhatsAppMessage.phone.
  phone: { type: String, maxlength: 20 },
  // The WhatsApp profile name. Shown to a student as "linked as …". Informational only.
  profileName: { type: String, maxlength: 80 },
  // Last message from this person; opens the 24-hour window for free-form replies.
  lastInboundAt: { type: Date },

  optIn: {
    status: { type: String, enum: ['none', 'opted_in', 'opted_out'], default: 'none' },
    at: { type: Date },
    source: { type: String, enum: ['whatsapp', 'app'] },
    wording: { type: String, maxlength: 600 },
    wordingVersion: { type: String, maxlength: 40 },
  },
  // Append-only record of every opt-in and opt-out.
  consentLog: { type: [consentEventSchema], default: [] },

  // The SafeRoute user who linked this WhatsApp, if any. One identity per user.
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });

whatsAppIdentitySchema.index({ bsuid: 1 }, { unique: true, partialFilterExpression: { bsuid: { $type: 'string' } } });
whatsAppIdentitySchema.index({ phone: 1 }, { unique: true, partialFilterExpression: { phone: { $type: 'string' } } });
whatsAppIdentitySchema.index({ userId: 1 }, { unique: true, partialFilterExpression: { userId: { $type: 'objectId' } } });

module.exports = mongoose.model('WhatsAppIdentity', whatsAppIdentitySchema);
