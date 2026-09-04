const mongoose = require('mongoose');

const pointSchema = new mongoose.Schema(
  {
    lat: { type: Number, required: true },
    lng: { type: Number, required: true },
    at: { type: Date, default: Date.now },
  },
  { _id: false }
);

const liveShareSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true,
  },
  token: {
    type: String,
    required: true,
    unique: true,
    index: true,
  },
  kind: {
    type: String,
    enum: ['sos', 'checkin', 'walk'],
    required: true,
  },
  status: {
    type: String,
    enum: ['active', 'stopped', 'expired'],
    default: 'active',
    index: true,
  },
  expiresAt: { type: Date, required: true, index: true },
  stoppedAt: Date,
  destination: { type: String, trim: true, maxlength: 120 },
  includeLocation: { type: Boolean, default: true },
  lastLocation: {
    lat: Number,
    lng: Number,
    accuracy: Number,
    updatedAt: Date,
  },
  trail: { type: [pointSchema], default: [] },
  invitedUserIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  invitedEmails: [{ type: String, lowercase: true, trim: true }],
  contactIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Contact' }],
  checkinId: { type: mongoose.Schema.Types.ObjectId, ref: 'Checkin' },
  incidentId: { type: mongoose.Schema.Types.ObjectId, ref: 'EmergencyIncident' },
  createdAt: { type: Date, default: Date.now },
});

liveShareSchema.index({ userId: 1, status: 1 });
liveShareSchema.index({ invitedUserIds: 1, status: 1 });

module.exports = mongoose.model('LiveShare', liveShareSchema);
