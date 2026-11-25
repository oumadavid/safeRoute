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
  // The WhatsApp person this message came from or went to (WhatsAppIdentity).
  identityId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'WhatsAppIdentity',
    index: true,
  },
  // Outbound only: why it was sent (`command_reply`, `message`, `template`), and for a refused
  // send the reason (`opted_out`, `not_opted_in`, `outside_window`, `template_not_configured`).
  kind: {
    type: String,
    maxlength: 40,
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
