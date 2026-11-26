const mongoose = require('mongoose');

/**
 * One WhatsApp message about a welfare check to one contact. Same claim-before-send rule as
 * CheckinNotification and SosNotification: unique (welfareCheckId, contactId, event), claimed as `pending`.
 *   welfare_answer       the requester hears the student's answer
 *   welfare_no_reply     the requester hears there was no answer in time
 *   welfare_escalation   the other contacts hear there was no answer in time
 *   welfare_late_answer  everyone told about the missing answer hears the late answer
 *   contact_reached      another contact says they reached the student
 */
const welfareNotificationSchema = new mongoose.Schema({
  welfareCheckId: { type: mongoose.Schema.Types.ObjectId, ref: 'WelfareCheck', required: true },
  contactId: { type: mongoose.Schema.Types.ObjectId, ref: 'Contact', required: true },
  userId: { type: String, required: true },
  event: {
    type: String,
    enum: ['welfare_answer', 'welfare_no_reply', 'welfare_escalation', 'welfare_late_answer', 'contact_reached'],
    required: true,
  },
  channel: { type: String, enum: ['whatsapp'], default: 'whatsapp' },
  status: { type: String, enum: ['pending', 'sent', 'delivered', 'read', 'failed', 'refused'], default: 'pending' },
  reason: { type: String, maxlength: 300 },
  identityId: { type: mongoose.Schema.Types.ObjectId, ref: 'WhatsAppIdentity' },
  messageRowId: { type: mongoose.Schema.Types.ObjectId, ref: 'WhatsAppMessage' },
  providerId: { type: String, maxlength: 140 },
}, { timestamps: true });

welfareNotificationSchema.index({ welfareCheckId: 1, contactId: 1, event: 1 }, { unique: true });
welfareNotificationSchema.index({ providerId: 1 }, { partialFilterExpression: { providerId: { $type: 'string' } } });
welfareNotificationSchema.index({ status: 1, updatedAt: 1 });

module.exports = mongoose.model('WelfareNotification', welfareNotificationSchema);
