const mongoose = require('mongoose');

/**
 * The numbered list a contact was shown when they had more than one open alert ("REACHED 2").
 * The number always refers to this stored list, never to a fresh ordering, so a new alert arriving
 * in between cannot point the number at the wrong one. One list per identity; it expires quickly.
 */
const replyChoiceSchema = new mongoose.Schema({
  identityId: { type: mongoose.Schema.Types.ObjectId, ref: 'WhatsAppIdentity', required: true },
  options: [{
    _id: false,
    targetType: { type: String, enum: ['checkin', 'sos', 'welfare'], required: true },
    targetId: { type: mongoose.Schema.Types.ObjectId, required: true },
    contactId: { type: mongoose.Schema.Types.ObjectId, required: true },
    userId: { type: String, required: true },
    label: { type: String, maxlength: 120 },
  }],
  expiresAt: { type: Date, required: true },
});

replyChoiceSchema.index({ identityId: 1 }, { unique: true });
replyChoiceSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.model('WhatsAppReplyChoice', replyChoiceSchema);
