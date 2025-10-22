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
      default: 'Point'
    },
    coordinates: {
      type: [Number], // [longitude, latitude]
      required: true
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
    role: String // 'security', 'medical', 'friend', etc.
  }],
  notificationsSent: {
    sms: { type: Boolean, default: false },
    email: { type: Boolean, default: false },
    push: { type: Boolean, default: false }
  }
}, {
  timestamps: true
});

// Create geospatial index for location-based queries
emergencyIncidentSchema.index({ location: '2dsphere' });
emergencyIncidentSchema.index({ userId: 1, triggeredAt: -1 });
emergencyIncidentSchema.index({ status: 1 });

module.exports = mongoose.model('EmergencyIncident', emergencyIncidentSchema);