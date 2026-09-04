const mongoose = require('mongoose');

const pointSchema = new mongoose.Schema({
  type: {
    type: String,
    enum: ['Point'],
    required: true
  },
  coordinates: {
    type: [Number], // [longitude, latitude]
    required: true
  }
});

const routeSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  name: {
    type: String,
    required: true,
    trim: true,
    maxlength: 100
  },
  destinationName: {
    type: String,
    trim: true,
    maxlength: 200,
    default: ''
  },
  startLocation: {
    type: pointSchema,
    required: true
  },
  endLocation: {
    type: pointSchema,
    required: true
  },
  waypoints: [pointSchema],
  geometry: {
    type: {
      type: String,
      enum: ['LineString'],
    },
    coordinates: {
      type: [[Number]],
      default: undefined,
    },
  },
  distance: {
    type: Number, // in meters
    required: true
  },
  estimatedTime: {
    type: Number, // in seconds
    required: true
  },
  safetyScore: {
    type: Number,
    min: 0,
    max: 100,
    default: 0
  },
  isPublic: {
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

routeSchema.index({ startLocation: '2dsphere' });
routeSchema.index({ endLocation: '2dsphere' });
routeSchema.index({ userId: 1 });

module.exports = mongoose.model('Route', routeSchema);
