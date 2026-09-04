const mongoose = require('mongoose');

const locationSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true,
    maxlength: 100
  },
  location: {
    type: { type: String, enum: ['Point'], default: 'Point' },
    coordinates: { type: [Number], required: true } // [lng, lat]
  },
  type: {
    type: String,
    enum: [
      'university', 'hospital', 'market', 'transport', 'bank', 'restaurant',
      'pharmacy', 'fuel', 'school', 'religious', 'shopping', 'residential',
      'sports', 'services', 'commercial', 'police', 'other'
    ],
    default: 'other'
  },
  description: { type: String, trim: true, maxlength: 200 },
  source: {
    type: String,
    enum: ['seeded', 'user_destination', 'admin_added'],
    default: 'seeded'
  },
  visitCount: { type: Number, default: 0 },
  lastVisited: { type: Date },
  isVerified: { type: Boolean, default: false },
  isActive: { type: Boolean, default: true }
}, { timestamps: true });

locationSchema.index({ location: '2dsphere' });
locationSchema.index({ name: 'text', description: 'text' });
locationSchema.index({ isActive: 1, name: 1 });

module.exports = mongoose.model('Location', locationSchema);
