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

const checkinSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  location: {
    type: pointSchema,
    required: true
  },
  message: {
    type: String,
    maxlength: 200
  },
  isSafe: {
    type: Boolean,
    default: true
  },
  duration: {
    type: Number, // in minutes
    default: 60
  },
  notifiedContacts: [{
    name: String,
    phone: String
  }],
  completed: {
    type: Boolean,
    default: false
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

checkinSchema.index({ location: '2dsphere' });
checkinSchema.index({ userId: 1, createdAt: -1 });

module.exports = mongoose.model('Checkin', checkinSchema);