const mongoose = require('mongoose');

/**
 * One WhatsApp message about an SOS (EmergencyIncident) to one contact: the SOS alert, "a contact
 * says they reached them", or "the student says they are safe". Same claim-before-send rule as
 * CheckinNotification: unique (incidentId, contactId, event), claimed as `pending`. SMS and email
 * for the SOS are not recorded here and never wait on this row.
 */
const sosNotificationSchema = new mongoose.Schema({
  incidentId: { type: mongoose.Schema.Types.ObjectId, ref: 'EmergencyIncident', required: true },
  contactId: { type: mongoose.Schema.Types.ObjectId, ref: 'Contact', required: true },
  userId: { type: String, required: true },
  event: { type: String, enum: ['sos', 'contact_reached', 'safe'], required: true },
  channel: { type: String, enum: ['whatsapp'], default: 'whatsapp' },
  status: { type: String, enum: ['pending', 'sent', 'delivered', 'read', 'failed', 'refused'], default: 'pending' },
  reason: { type: String, maxlength: 300 },
  identityId: { type: mongoose.Schema.Types.ObjectId, ref: 'WhatsAppIdentity' },
  messageRowId: { type: mongoose.Schema.Types.ObjectId, ref: 'WhatsAppMessage' },
  providerId: { type: String, maxlength: 140 },
}, { timestamps: true });

sosNotificationSchema.index({ incidentId: 1, contactId: 1, event: 1 }, { unique: true });
sosNotificationSchema.index({ providerId: 1 }, { partialFilterExpression: { providerId: { $type: 'string' } } });
sosNotificationSchema.index({ status: 1, updatedAt: 1 });

module.exports = mongoose.model('SosNotification', sosNotificationSchema);
