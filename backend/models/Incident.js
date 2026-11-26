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
  // Required for app reports. A WhatsApp report may have none (locationSource 'none'): it is then
  // off the map and out of route scores, which only query incidents with a location.
  location: {
    type: pointSchema,
    required: function locationRequired() { return this.source !== 'whatsapp'; }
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
  images: [String], // store file paths or URLs. WhatsApp photos are listed here only once verified.

  // ── Reports from WhatsApp (Sprint 6) ─────────────────────────────────────
  source: { type: String, enum: ['app', 'whatsapp'], default: 'app' },
  locationSource: { type: String, enum: ['app', 'whatsapp_pin', 'live_share', 'app_ping', 'none'] },
  // Where the description came from: the REPORT text, a voice-note transcript, or nothing yet.
  descriptionSource: { type: String, enum: ['text', 'voice', 'none'] },
  attachUntil: Date, // photos, voice notes and a pin attach until then
  cancelUntil: Date, // CANCEL REPORT works until then; nearby alerts wait for it
  nearbyNotifiedAt: Date,
  transcriptStatus: { type: String, enum: ['pending', 'done', 'unavailable'] },
  transcriptRev: { type: Number, default: 0 }, // optimistic lock for rebuilding the transcript
  // Private: never returned unless a query asks for it (admin views do).
  transcript: { type: String, maxlength: 5000, select: false },
  reporterIdentityId: { type: mongoose.Schema.Types.ObjectId, ref: 'WhatsAppIdentity', select: false },
  reportMessageId: { type: String, maxlength: 140, select: false },
  media: {
    type: [{
      _id: false,
      kind: { type: String, enum: ['image', 'audio'], required: true },
      sourceKey: { type: String, required: true }, // provider message id + index: one claim per file
      status: { type: String, enum: ['processing', 'stored', 'deleted'], default: 'processing' },
      publicId: String, // unguessable id used in /api/media/<publicId>
      fileId: mongoose.Schema.Types.ObjectId, // GridFS file
      contentType: String,
      size: Number,
      durationSec: Number,
      // Voice notes: machine-generated, unverified transcript of this file.
      transcriptStatus: { type: String, enum: ['pending', 'done', 'unavailable'] },
      transcript: { type: String, maxlength: 5000 },
      transcriptReason: String,
      storedAt: Date,
      deletedAt: Date,
      deletedReason: String,
    }],
    select: false,
  },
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
incidentSchema.index({ reportMessageId: 1 }, { unique: true, partialFilterExpression: { reportMessageId: { $type: 'string' } } });
incidentSchema.index({ reporterIdentityId: 1, createdAt: -1 }, { partialFilterExpression: { source: 'whatsapp' } });
incidentSchema.index({ 'media.publicId': 1 }, { partialFilterExpression: { 'media.publicId': { $type: 'string' } } });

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
