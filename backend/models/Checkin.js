const mongoose = require('mongoose');

const checkinSchema = new mongoose.Schema({
  userId: {
    type: String,
    required: true,
    default: 'demo-user'
  },
  // Add a string location field for display
  locationString: {
    type: String,
    required: true,
    default: 'Current Location'
  },
  // Keep the GeoJSON for future geospatial features
  location: {
    type: {
      type: String,
      enum: ['Point'],
    },
    coordinates: {
      type: [Number],
    }
  },
  duration: {
    type: Number,
    required: true
  },
  startTime: {
    type: Date,
    default: Date.now
  },
  endTime: {
    type: Date,
    required: true
  },
  status: {
    type: String,
    enum: ['active', 'completed', 'expired'],
    default: 'active'
  },
  contactsNotified: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Contact'
  }],
  completedAt: {
    type: Date
  },
  reminderSent: {
    type: Boolean,
    default: false,
  },
  // When the watcher marked it expired and alerted the contacts.
  expiredAt: {
    type: Date
  },
  // Where it was started: the web app or a WhatsApp WALK command.
  source: {
    type: String,
    enum: ['web', 'whatsapp'],
    default: 'web'
  },
  // Where the student said they were walking to (WhatsApp WALK ... to <place>).
  destination: {
    type: String,
    maxlength: 120
  },
  // How a completed check-in ended: arrived, arrived_late (after expiry, within the grace period),
  // cancelled, or replaced (a new check-in started).
  endReason: {
    type: String,
    enum: ['arrived', 'arrived_late', 'cancelled', 'replaced']
  },
  // The latest contact reply to the missed check-in alert (Sprint 4).
  latestResponse: {
    contactId: { type: mongoose.Schema.Types.ObjectId, ref: 'Contact' },
    contactName: String,
    response: { type: String, enum: ['on_my_way', 'reached', 'call_security'] },
    at: Date,
  },
  // Set once, atomically, by the first contact who replies REACHED: the alert is handled. Handled is
  // not resolved — the check-in still ends only when the student arrives (or it is closed).
  handledAt: {
    type: Date
  },
  handledByContactId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Contact'
  },
  handledByName: {
    type: String
  },
  // The WhatsApp message (provider id) that started it, so a retried webhook does not start a second one.
  sourceMessageId: {
    type: String,
    maxlength: 140
  },
});

checkinSchema.index({ sourceMessageId: 1 }, { unique: true, partialFilterExpression: { sourceMessageId: { $type: 'string' } } });

checkinSchema.index({ location: '2dsphere' }, { sparse: true });
checkinSchema.index({ status: 1, endTime: 1, reminderSent: 1 });

module.exports = mongoose.model('Checkin', checkinSchema);