const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema({
  username: {
    type: String,
    required: true,
    unique: true,
    trim: true,
    minlength: 3,
    maxlength: 30,
  },
  email: {
    type: String,
    required: true,
    unique: true,
    trim: true,
    lowercase: true,
  },
  password: {
    type: String,
    required: true,
    minlength: 6, // schema floor; real enforcement is in validation middleware
  },

  // ── Personal ──────────────────────────────────────────────────────────────
  firstName: { type: String, required: true, trim: true, maxlength: 50 },
  lastName:  { type: String, required: true, trim: true, maxlength: 50 },
  phone:     { type: String, trim: true },

  // ── Role / status ─────────────────────────────────────────────────────────
  role:     { type: String, enum: ['user', 'admin'], default: 'user' },
  isActive: { type: Boolean, default: true },
  lastActive: { type: Date, default: Date.now },
  adminNotes: String,

  // ── Email verification ────────────────────────────────────────────────────
  emailVerified:              { type: Boolean, default: false },
  emailVerificationToken:     { type: String, select: false },
  emailVerificationExpires:   { type: Date,   select: false },

  // ── Account lockout ───────────────────────────────────────────────────────
  loginAttempts: { type: Number, default: 0 },
  lockUntil:     { type: Date },

  // ── Password management ───────────────────────────────────────────────────
  passwordChangedAt:  { type: Date },
  passwordResetToken: { type: String, select: false },
  passwordResetExpires: { type: Date, select: false },
  // Last 5 hashed passwords — checked on reset/change to prevent reuse
  passwordHistory: { type: [String], select: false, default: [] },

  // ── Refresh tokens (long-lived session, survives tab close / PWA kill) ────
  refreshTokenHash:    { type: String, select: false, index: true },
  refreshTokenExpires: { type: Date,   select: false },

  // ── Emergency & premium ───────────────────────────────────────────────────
  emergencyContacts: [{ name: String, phone: String, relationship: String }],
  isPremium:    { type: Boolean, default: false },
  premiumExpiry: Date,
  createdAt:    { type: Date, default: Date.now },

  // ── App settings ──────────────────────────────────────────────────────────
  preferences: {
    safeMode: { type: Boolean, default: false },
    emergencyContacts: [{ name: String, phone: String, relationship: String }],
  },
  notificationSettings: {
    email: { type: Boolean, default: true },
    sms:   { type: Boolean, default: false },
    push:  { type: Boolean, default: true },
    // Off until the user links WhatsApp and opts in; mirrors their WhatsAppIdentity opt-in.
    whatsapp: { type: Boolean, default: false },
    incidentNearby:  { type: Boolean, default: true },
    liveShare:       { type: Boolean, default: true },
    checkinExpired:  { type: Boolean, default: true },
    checkinReminder: { type: Boolean, default: true },
    // Sprint 5: whether the student's saved contacts may start a welfare check on them.
    welfareChecks:   { type: Boolean, default: true },
  },
  lastKnownLocation: {
    type: {
      type: String,
      enum: ['Point'],
    },
    coordinates: {
      type: [Number],
    },
  },
  lastKnownLocationAt: Date,
  // Held for a few seconds while NEED HELP opens an SOS, so two at once open one (services/sosService.js).
  sosLockUntil: Date,
  appSettings: {
    theme:            { type: String, enum: ['system', 'light', 'dark'], default: 'light' },
    distanceUnit:     { type: String, enum: ['kilometers', 'miles'], default: 'kilometers' },
    routePriority:    { type: String, enum: ['safest', 'fastest', 'balanced'], default: 'safest' },
    autoRefreshAlerts:          { type: Boolean, default: true },
    shareLocation:              { type: Boolean, default: true },
    emergencyLocationSharing:   { type: Boolean, default: true },
    saveRouteHistory:           { type: Boolean, default: true },
    anonymousIncidentReports:   { type: Boolean, default: false },
    analyticsConsent:           { type: Boolean, default: false },
  },
  savedLocations: [{
    name:    { type: String, required: true },
    address: String,
    lat:     Number,
    lng:     Number,
  }],
});

// ── Virtual: is the account currently locked? ─────────────────────────────────
userSchema.virtual('isLocked').get(function () {
  return !!(this.lockUntil && this.lockUntil > Date.now());
});

// ── Pre-save: hash password + record change timestamp ────────────────────────
userSchema.pre('save', async function (next) {
  if (!this.isModified('password')) return next();
  this.password = await bcrypt.hash(this.password, 12);
  this.passwordChangedAt = new Date(Date.now() - 1000); // slightly in the past so JWTs issued immediately are valid
  next();
});

// ── Methods ───────────────────────────────────────────────────────────────────

userSchema.methods.correctPassword = async function (candidatePassword, userPassword) {
  return bcrypt.compare(candidatePassword, userPassword);
};

const MAX_ATTEMPTS = 5;
const LOCK_DURATION_MS = 15 * 60 * 1000; // 15 minutes

userSchema.methods.incrementLoginAttempts = async function () {
  // If a previous lock has expired, restart the counter
  if (this.lockUntil && this.lockUntil < Date.now()) {
    return this.updateOne({
      $set:   { loginAttempts: 1 },
      $unset: { lockUntil: 1 },
    });
  }

  const updates = { $inc: { loginAttempts: 1 } };
  if (this.loginAttempts + 1 >= MAX_ATTEMPTS && !this.isLocked) {
    updates.$set = { lockUntil: new Date(Date.now() + LOCK_DURATION_MS) };
  }
  return this.updateOne(updates);
};

userSchema.methods.clearLoginAttempts = function () {
  return this.updateOne({
    $set:   { loginAttempts: 0 },
    $unset: { lockUntil: 1 },
  });
};

// Returns true if candidatePassword matches any entry in passwordHistory
userSchema.methods.isPasswordInHistory = async function (candidatePassword) {
  for (const hash of this.passwordHistory || []) {
    if (await bcrypt.compare(candidatePassword, hash)) return true;
  }
  return false;
};

userSchema.pre('save', function (next) {
  const coords = this.lastKnownLocation?.coordinates;
  if (!Array.isArray(coords) || coords.length !== 2) {
    this.set('lastKnownLocation', undefined);
  }
  next();
});

userSchema.index({ lastKnownLocation: '2dsphere' });

function invalidateAuthUser() {
  const id = typeof this.getQuery === 'function' ? this.getQuery()._id : this._id;
  if (id) require('../services/authUserCache').invalidate(id);
}

userSchema.post('save', invalidateAuthUser);
userSchema.post('findOneAndUpdate', invalidateAuthUser);
userSchema.post('updateOne', invalidateAuthUser);
userSchema.post('findOneAndDelete', invalidateAuthUser);
userSchema.post('deleteOne', invalidateAuthUser);

module.exports = mongoose.model('User', userSchema);
