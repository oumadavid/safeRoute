const mongoose = require('mongoose');

const emergencyIncidentSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  location: {
    type: {
      type: String,
      enum: ['Point'],
    },
    coordinates: {
      type: [Number],
    }
  },
  emergencyContacts: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Contact'
  }],
  status: {
    type: String,
    enum: ['active', 'resolved', 'cancelled'],
    default: 'active'
  },
  triggeredAt: {
    type: Date,
    default: Date.now
  },
  resolvedAt: {
    type: Date
  },
  // Additional emergency-specific fields
  locationDescription: String,
  additionalInfo: String,
  audioRecording: String, // URL to emergency audio recording
  photos: [String], // URLs to emergency photos
  respondedBy: [{
    responderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    respondedAt: Date,
    role: String, // 'security', 'medical', 'friend', 'contact', etc.
    // A saved contact who answered on WhatsApp (Sprint 4): on_my_way, reached or call_security.
    contactId: { type: mongoose.Schema.Types.ObjectId, ref: 'Contact' },
    contactName: String,
    response: { type: String, enum: ['on_my_way', 'reached', 'call_security'] },
  }],
  // The first contact who said they reached the student. This does NOT resolve the SOS: it stays
  // active until the student confirms they are safe or an admin closes it.
  contactReachedAt: { type: Date },
  contactReachedByContactId: { type: mongoose.Schema.Types.ObjectId, ref: 'Contact' },
  contactReachedByName: { type: String },
  // Who resolved it: the student (CLOSE SOS on WhatsApp or the web button) or an admin.
  resolvedBy: { type: String, enum: ['student', 'admin'] },
  resolvedByAdminId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  notificationsSent: {
    sms: { type: Boolean, default: false },
    email: { type: Boolean, default: false },
    push: { type: Boolean, default: false }
  }
}, {
  timestamps: true
});

// Create geospatial index for location-based queries
emergencyIncidentSchema.index({ location: '2dsphere' }, { sparse: true });
emergencyIncidentSchema.index({ userId: 1, triggeredAt: -1 });
emergencyIncidentSchema.index({ status: 1 });

module.exports = mongoose.model('EmergencyIncident', emergencyIncidentSchema);