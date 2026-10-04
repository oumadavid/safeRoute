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
  severity: {
    type: String,
    enum: ['low', 'medium', 'high', 'critical'],
    default: 'medium'
  },
  isVerified: {
    type: Boolean,
    default: false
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
incidentSchema.index({ createdAt: -1 });

function bustIncidentReads() {
  const cache = require('../services/memoryCache');
  cache.delPrefix('analytics:');
  cache.delPrefix('incidents:nearby:');
  require('../services/safetyService').clearIncidentCache();
}

incidentSchema.post('save', bustIncidentReads);
incidentSchema.post('findOneAndUpdate', bustIncidentReads);
incidentSchema.post('findOneAndDelete', bustIncidentReads);
incidentSchema.post('deleteOne', bustIncidentReads);

module.exports = mongoose.model('Incident', incidentSchema);
