const mongoose = require('mongoose');

/**
 * What is left of a WhatsApp incident report the student cancelled (Sprint 6): who (their WhatsApp
 * identity), when it was reported, and when it was cancelled. The text, media and transcript are
 * deleted. Kept for abuse tracking (cancelled reports also count towards the hourly limit).
 */
const reportTombstoneSchema = new mongoose.Schema({
  reporterIdentityId: { type: mongoose.Schema.Types.ObjectId, ref: 'WhatsAppIdentity', required: true },
  reportedAt: { type: Date, required: true },
  cancelledAt: { type: Date, required: true },
  cancelled: { type: Boolean, default: true },
});

reportTombstoneSchema.index({ reporterIdentityId: 1, reportedAt: -1 });

module.exports = mongoose.model('ReportTombstone', reportTombstoneSchema);
