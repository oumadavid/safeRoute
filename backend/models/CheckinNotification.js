const mongoose = require('mongoose');

/**
 * One WhatsApp message about a check-in to one contact: started, arrived, arrived late, cancelled,
 * or not arrived. The unique (checkinId, contactId, event) key is claimed as `pending` before the
 * send, so a retry, an overlapping watcher run or a second API instance cannot send it twice.
 * Provider status callbacks keep `status` current (sent → delivered → read, or failed).
 * SMS and email alerts are not recorded here and never wait on this row.
 */
const checkinNotificationSchema = new mongoose.Schema({
  checkinId: { type: mongoose.Schema.Types.ObjectId, ref: 'Checkin', required: true },
  contactId: { type: mongoose.Schema.Types.ObjectId, ref: 'Contact', required: true },
  userId: { type: String, required: true },
  // contact_reached: another contact said they reached the student (Sprint 4).
  event: { type: String, enum: ['started', 'arrived', 'arrived_late', 'cancelled', 'not_arrived', 'contact_reached'], required: true },
  channel: { type: String, enum: ['whatsapp'], default: 'whatsapp' },
  // pending → sent → delivered → read, or failed / refused.
  status: { type: String, enum: ['pending', 'sent', 'delivered', 'read', 'failed', 'refused'], default: 'pending' },
  // Why it was refused or failed: not_linked, not_opted_in, opted_out, outside_window,
  // template_not_configured, interrupted, or the provider error.
  reason: { type: String, maxlength: 300 },
  identityId: { type: mongoose.Schema.Types.ObjectId, ref: 'WhatsAppIdentity' },
  messageRowId: { type: mongoose.Schema.Types.ObjectId, ref: 'WhatsAppMessage' },
  providerId: { type: String, maxlength: 140 },
}, { timestamps: true });

checkinNotificationSchema.index({ checkinId: 1, contactId: 1, event: 1 }, { unique: true });
checkinNotificationSchema.index({ providerId: 1 }, { partialFilterExpression: { providerId: { $type: 'string' } } });
checkinNotificationSchema.index({ status: 1, updatedAt: 1 });

module.exports = mongoose.model('CheckinNotification', checkinNotificationSchema);
