const mongoose = require('mongoose');

/**
 * One failed LINK attempt, counted per key (`bsuid:…`, `from:…`, `global`) to rate-limit guessing.
 * Stored in MongoDB so the limit holds across API instances. Rows expire after an hour.
 */
const whatsAppLinkAttemptSchema = new mongoose.Schema({
  key: { type: String, required: true, maxlength: 160 },
  at: { type: Date, required: true, default: Date.now },
});

whatsAppLinkAttemptSchema.index({ key: 1, at: -1 });
whatsAppLinkAttemptSchema.index({ at: 1 }, { expireAfterSeconds: 60 * 60 });

module.exports = mongoose.model('WhatsAppLinkAttempt', whatsAppLinkAttemptSchema);
