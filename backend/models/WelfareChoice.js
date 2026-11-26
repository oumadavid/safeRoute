const mongoose = require('mongoose');

/**
 * The numbered list a contact of several students was shown after CHECK ("CHECK 2").
 * The number always refers to this stored list. One list per identity; it expires quickly.
 * Kept apart from WhatsAppReplyChoice so a CHECK list never replaces a REACHED list.
 */
const welfareChoiceSchema = new mongoose.Schema({
  identityId: { type: mongoose.Schema.Types.ObjectId, ref: 'WhatsAppIdentity', required: true },
  options: [{
    _id: false,
    contactId: { type: mongoose.Schema.Types.ObjectId, required: true },
    userId: { type: mongoose.Schema.Types.ObjectId, required: true },
    label: { type: String, maxlength: 120 },
  }],
  expiresAt: { type: Date, required: true },
});

welfareChoiceSchema.index({ identityId: 1 }, { unique: true });
welfareChoiceSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.model('WelfareChoice', welfareChoiceSchema);
