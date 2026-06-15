const mongoose = require('mongoose');

const pushSubscriptionSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    unique: true, // one active subscription per user
    index: true,
  },
  subscription: {
    type: mongoose.Schema.Types.Mixed, // PushSubscription JSON object
    required: true,
  },
}, { timestamps: true });

module.exports = mongoose.model('PushSubscription', pushSubscriptionSchema);
