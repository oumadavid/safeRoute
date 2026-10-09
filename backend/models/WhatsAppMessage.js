const mongoose = require('mongoose');

const whatsAppMessageSchema = new mongoose.Schema({
  direction: {
    type: String,
    enum: ['inbound', 'outbound'],
    required: true,
  },
  phone: {
    type: String,
    required: true,
  },
  providerId: {
    type: String,
  },
  replyToProviderId: {
    type: String,
  },
  bodySummary: {
    type: String,
    default: '',
    maxlength: 400,
  },
  status: {
    type: String,
    required: true,
  },
  error: {
    type: String,
    maxlength: 300,
  },
  providerTimestamp: {
    type: Date,
  },
}, { timestamps: true });

whatsAppMessageSchema.index({ providerId: 1 }, { unique: true, sparse: true });
whatsAppMessageSchema.index(
  { replyToProviderId: 1 },
  {
    unique: true,
    partialFilterExpression: {
      direction: 'outbound',
      replyToProviderId: { $type: 'string' },
    },
  }
);

module.exports = mongoose.model('WhatsAppMessage', whatsAppMessageSchema);
