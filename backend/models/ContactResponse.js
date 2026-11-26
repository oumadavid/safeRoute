const mongoose = require('mongoose');

/**
 * A contact's answer to an alert they received on WhatsApp: on my way, reached, or call security.
 * One row per reply message (unique messageId), so a retried webhook records it once. Every reply is
 * kept, including a second REACHED that did not change anything.
 */
const contactResponseSchema = new mongoose.Schema({
  targetType: { type: String, enum: ['checkin', 'sos', 'welfare'], required: true },
  targetId: { type: mongoose.Schema.Types.ObjectId, required: true },
  userId: { type: String, required: true }, // the student
  contactId: { type: mongoose.Schema.Types.ObjectId, ref: 'Contact', required: true },
  contactName: { type: String, maxlength: 100 },
  identityId: { type: mongoose.Schema.Types.ObjectId, ref: 'WhatsAppIdentity', required: true },
  response: { type: String, enum: ['on_my_way', 'reached', 'call_security'], required: true },
  messageId: { type: String, required: true, maxlength: 140 },
  at: { type: Date, default: Date.now },
});

contactResponseSchema.index({ messageId: 1 }, { unique: true });
contactResponseSchema.index({ targetType: 1, targetId: 1, at: -1 });

module.exports = mongoose.model('ContactResponse', contactResponseSchema);
