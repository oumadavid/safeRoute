const mongoose = require('mongoose');

const notificationSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: false,
    default: null
  },
  type: {
    type: String,
    required: true,
    enum: [
      'incident_alert',
      'incident_nearby',
      'incident_resolved',
      'live_share',
      'checkin_expired',
      'checkin_reminder',
      'contact_reply',
      'welfare_check',
      'premium_offer',
      'system',
      'other',
    ],
  },
  title: {
    type: String,
    required: true,
    maxlength: 100
  },
  message: {
    type: String,
    required: true,
    maxlength: 500
  },
  isRead: {
    type: Boolean,
    default: false
  },
  readBy: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }],
  deletedBy: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }],
  relatedId: mongoose.Schema.Types.ObjectId,
  actionUrl: String,
  createdAt: {
    type: Date,
    default: Date.now
  }
});

notificationSchema.index({ userId: 1, isRead: 1 });
notificationSchema.index({ createdAt: -1 });
notificationSchema.index({ readBy: 1 });
notificationSchema.index({ deletedBy: 1 });

module.exports = mongoose.model('Notification', notificationSchema);
