const mongoose = require('mongoose');

const contactSchema = new mongoose.Schema({
  userId: {
    type: String,
    required: true,
    index: true,
  },
  name: {
    type: String,
    required: true
  },
  phone: {
    type: String,
    required: true
  },
  email: {
    type: String
  },
  relationship: {
    type: String
  },
  createdAt: {
    type: Date,
    default: Date.now
  },
  // Set when the contact sends the student's invite code from WhatsApp (LINK <code>).
  whatsAppIdentityId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'WhatsAppIdentity',
  },
  whatsAppLinkedAt: {
    type: Date
  }
});

module.exports = mongoose.model('Contact', contactSchema);