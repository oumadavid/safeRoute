const mongoose = require('mongoose');

const pointSchema = new mongoose.Schema({
  type: {
    type: String,
    enum: ['Point'],
    required: true
  },
  coordinates: {
    type: [Number],
    required: true
  }
});

const incidentSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  type: {
    type: String,
    required: true,
    enum: [
      'suspicious_activity',
      'unauthorized_access',
      'vandalism',
      'medical_emergency',
      'fire_hazard',
      'theft',
      'other'
    ]
  },
  location: {
    type: pointSchema,
    required: true
  },
  description: {
    type: String,
    maxlength: 500
  },
  status: {
    type: String,
    enum: [
      'pending',
      'pending_verification',
      'verified',
      'approved',
      'rejected',
      'under_investigation',
      'hotspot_confirmed',
      'resolved',
      'active',
      'pending_review'
    ],
    default: 'pending'
  },
  severity: {
    type: String,
    enum: ['low', 'medium', 'high', 'critical'],
    default: 'medium'
  },
  isVerified: {
    type: Boolean,
    default: false
  },
  isHotspot: {
    type: Boolean,
    default: false
  },
  reviewedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null
  },
  reviewedAt: {
    type: Date,
    default: null
  },
  adminNotes: {
    type: String,
    maxlength: 1000,
    default: ''
  },
  hotspotLabel: {
    type: String,
    default: ''
  },
  images: [String], // store file paths or URLs
  createdAt: {
    type: Date,
    default: Date.now
  },
  updatedAt: {
    type: Date,
    default: Date.now
  }
});

incidentSchema.index({ location: '2dsphere' });

module.exports = mongoose.model('Incident', incidentSchema);
