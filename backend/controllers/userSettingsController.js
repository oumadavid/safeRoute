const User = require('../models/User');
const Location = require('../models/Location');
const crypto = require('crypto');
const emailService = require('../services/emailService');
const whatsappAccount = require('../services/whatsappAccount');

const defaultNotificationSettings = {
  email: true,
  sms: false,
  push: true,
  whatsapp: false,
  incidentNearby: true,
  liveShare: true,
  checkinExpired: true,
  checkinReminder: true,
  welfareChecks: true,
};

const normalizeNotificationSettings = (settings = {}) => ({
  ...defaultNotificationSettings,
  ...settings,
});

const defaultAppSettings = {
  theme: 'light',
  distanceUnit: 'kilometers',
  routePriority: 'safest',
  autoRefreshAlerts: true,
  shareLocation: true,
  emergencyLocationSharing: true,
  saveRouteHistory: true,
  anonymousIncidentReports: false,
  analyticsConsent: false,
};

const normalizeAppSettings = (settings = {}) => ({
  ...defaultAppSettings,
  ...settings,
});

/** GET /api/user/preferences */
exports.getPreferences = async (req, res) => {
  const user = await User.findById(req.user._id).select('preferences');
  res.json(user.preferences || { safeMode: false, emergencyContacts: [] });
};

/** PUT /api/user/preferences */
exports.updatePreferences = async (req, res) => {
  const { safeMode, emergencyContacts } = req.body;
  const update = {};
  if (typeof safeMode === 'boolean') {
    update['preferences.safeMode'] = safeMode;
    if (safeMode) update['appSettings.routePriority'] = 'safest';
  }
  if (Array.isArray(emergencyContacts)) update['preferences.emergencyContacts'] = emergencyContacts;

  const user = await User.findByIdAndUpdate(
    req.user._id,
    { $set: update },
    { new: true, runValidators: true, select: 'preferences' }
  );
  res.json(user.preferences);
};

/** GET /api/user/notifications */
exports.getNotificationSettings = async (req, res) => {
  const user = await User.findById(req.user._id).select('notificationSettings');
  res.json(normalizeNotificationSettings(user?.notificationSettings?.toObject?.() || user?.notificationSettings));
};

/** PUT /api/user/notifications */
exports.updateNotificationSettings = async (req, res) => {
  const { email, sms, push, whatsapp, incidentNearby, liveShare, checkinExpired, checkinReminder, welfareChecks } = req.body;

  // WhatsApp is consent, not just a preference: it goes through the opt-in record.
  if (typeof whatsapp === 'boolean') {
    try {
      await whatsappAccount.setUserWhatsApp(req.user._id, whatsapp);
    } catch (err) {
      if (err instanceof whatsappAccount.WhatsAppNotLinkedError) {
        return res.status(409).json({ message: err.message, code: 'WHATSAPP_NOT_LINKED' });
      }
      console.error('PUT /user/notifications whatsapp error:', err.message);
      return res.status(500).json({ message: 'Could not update WhatsApp notifications.' });
    }
  }

  const update = {};
  if (typeof email === 'boolean') update['notificationSettings.email'] = email;
  if (typeof sms === 'boolean') update['notificationSettings.sms'] = sms;
  if (typeof push === 'boolean') update['notificationSettings.push'] = push;
  if (typeof incidentNearby === 'boolean') update['notificationSettings.incidentNearby'] = incidentNearby;
  if (typeof liveShare === 'boolean') update['notificationSettings.liveShare'] = liveShare;
  if (typeof checkinExpired === 'boolean') update['notificationSettings.checkinExpired'] = checkinExpired;
  if (typeof checkinReminder === 'boolean') update['notificationSettings.checkinReminder'] = checkinReminder;
  if (typeof welfareChecks === 'boolean') update['notificationSettings.welfareChecks'] = welfareChecks;

  const user = await User.findByIdAndUpdate(
    req.user._id,
    { $set: update },
    { new: true, runValidators: true, select: 'notificationSettings' }
  );
  res.json(normalizeNotificationSettings(user.notificationSettings?.toObject?.() || user.notificationSettings));
};

/** POST /api/user/location — last-known ping for nearby incident alerts */
exports.pingLocation = async (req, res) => {
  try {
    const lat = Number(req.body?.lat);
    const lng = Number(req.body?.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      return res.status(400).json({ message: 'Valid lat and lng are required' });
    }

    const user = await User.findById(req.user._id).select('appSettings');
    if (user?.appSettings?.shareLocation === false) {
      return res.status(204).end();
    }

    await User.updateOne(
      { _id: req.user._id },
      {
        $set: {
          lastKnownLocation: { type: 'Point', coordinates: [lng, lat] },
          lastKnownLocationAt: new Date(),
        },
      }
    );

    res.status(204).end();
  } catch (error) {
    console.error('Location ping error:', error);
    res.status(500).json({ message: 'Could not update location' });
  }
};

/** GET /api/user/settings */
exports.getAppSettings = async (req, res) => {
  const user = await User.findById(req.user._id).select('appSettings');
  res.json(normalizeAppSettings(user?.appSettings?.toObject?.() || user?.appSettings));
};

/** PUT /api/user/settings */
exports.updateAppSettings = async (req, res) => {
  const {
    theme,
    distanceUnit,
    routePriority,
    autoRefreshAlerts,
    shareLocation,
    emergencyLocationSharing,
    saveRouteHistory,
    anonymousIncidentReports,
    analyticsConsent,
  } = req.body;

  const update = {};
  if (['system', 'light', 'dark'].includes(theme)) update['appSettings.theme'] = theme;
  if (['kilometers', 'miles'].includes(distanceUnit)) update['appSettings.distanceUnit'] = distanceUnit;
  if (['safest', 'fastest', 'balanced'].includes(routePriority)) update['appSettings.routePriority'] = routePriority;
  if (typeof autoRefreshAlerts === 'boolean') update['appSettings.autoRefreshAlerts'] = autoRefreshAlerts;
  if (typeof shareLocation === 'boolean') update['appSettings.shareLocation'] = shareLocation;
  if (typeof emergencyLocationSharing === 'boolean') update['appSettings.emergencyLocationSharing'] = emergencyLocationSharing;
  if (typeof saveRouteHistory === 'boolean') update['appSettings.saveRouteHistory'] = saveRouteHistory;
  if (typeof anonymousIncidentReports === 'boolean') update['appSettings.anonymousIncidentReports'] = anonymousIncidentReports;
  if (typeof analyticsConsent === 'boolean') update['appSettings.analyticsConsent'] = analyticsConsent;

  const user = await User.findByIdAndUpdate(
    req.user._id,
    { $set: update },
    { new: true, runValidators: true, select: 'appSettings' }
  );

  res.json(normalizeAppSettings(user.appSettings?.toObject?.() || user.appSettings));
};

exports.getNotifications = async (req, res) => {
  try {
    res.json({ notifications: true });
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
};

exports.updateNotifications = async (req, res) => {
  try {
    const { notifications } = req.body;
    res.json({ message: 'Notifications updated', notifications });
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
};

exports.getSafetyPreferences = async (req, res) => {
  try {
    res.json({
      safetyPreferences: {
        shareLocation: true,
        emergencyContacts: ['+254700000000']
      }
    });
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Update Safety Preferences
exports.updateSafetyPreferences = async (req, res) => {
  try {
    const { safetyPreferences } = req.body;
    res.json({
      message: 'Safety preferences updated successfully',
      safetyPreferences
    });
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
};


/** GET /api/user/locations */
exports.getSavedLocations = async (req, res) => {
  const user = await User.findById(req.user._id).select('savedLocations');
  res.json(user.savedLocations || []);
};

/** POST /api/user/locations */
exports.addSavedLocation = async (req, res) => {
  const { name, address, lat, lng } = req.body;
  if (!name) return res.status(400).json({ message: 'Location name is required' });

  let resolvedLat = Number(lat);
  let resolvedLng = Number(lng);
  if (!Number.isFinite(resolvedLat) || !Number.isFinite(resolvedLng)) {
    const q = String(address || name).trim();
    if (q.length >= 2) {
      const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const hit = await Location.findOne({
        isActive: true,
        name: { $regex: escaped, $options: 'i' },
      }).lean();
      if (hit?.location?.coordinates?.length >= 2) {
        resolvedLng = hit.location.coordinates[0];
        resolvedLat = hit.location.coordinates[1];
      }
    }
  }

  const user = await User.findById(req.user._id);
  user.savedLocations.push({
    name,
    address,
    lat: Number.isFinite(resolvedLat) ? resolvedLat : undefined,
    lng: Number.isFinite(resolvedLng) ? resolvedLng : undefined,
  });
  await user.save();

  res.status(201).json(user.savedLocations[user.savedLocations.length - 1]);
};

/** DELETE /api/user/locations/:id */
exports.deleteSavedLocation = async (req, res) => {
  const { id } = req.params;
  const user = await User.findById(req.user._id);
  user.savedLocations = user.savedLocations.filter((loc) => loc._id.toString() !== id);
  await user.save();
  res.json({ success: true });
};

/** GET /api/user/profile */
exports.getProfile = async (req, res) => {
  try {
    // Defensive check
    if (!req.user || !req.user._id) {
      return res.status(401).json({ message: 'User not authenticated.' });
    }

    const user = await User.findById(req.user._id).select(
      '_id username firstName lastName email phone isPremium'
    );

    if (!user) {
      return res.status(404).json({ message: 'User not found.' });
    }

    res.status(200).json(user);
  } catch (error) {
    console.error('Error in getProfile:', error.message);
    res.status(500).json({ message: 'Server error.' });
  }
};


/** PUT /api/user/profile */
exports.updateProfile = async (req, res) => {
  const { firstName, lastName, email, phone, password, currentPassword } = req.body;

  const user = await User.findById(req.user._id).select('+password +passwordHistory +emailVerificationToken +emailVerificationExpires');
  if (!user) return res.status(404).json({ message: 'User not found.' });

  if (firstName !== undefined) user.firstName = firstName;
  if (lastName !== undefined) user.lastName = lastName;
  if (phone !== undefined) user.phone = phone;

  const emailChanged = email !== undefined && String(email).trim().toLowerCase() !== String(user.email).toLowerCase();
  if (emailChanged) {
    const taken = await User.findOne({ email: String(email).trim().toLowerCase(), _id: { $ne: user._id } });
    if (taken) return res.status(400).json({ message: 'That email is already in use.' });
    user.email = String(email).trim().toLowerCase();
    user.emailVerified = false;
    const raw = crypto.randomBytes(32).toString('hex');
    user.emailVerificationToken = crypto.createHash('sha256').update(raw).digest('hex');
    user.emailVerificationExpires = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const verifyURL = `${process.env.CLIENT_URL}/verify-email/${raw}`;
    emailService.sendVerificationEmail(user.email, user.firstName, verifyURL)
      .catch((err) => console.error('Re-verify email failed:', err.message));
  }

  if (password) {
    if (!currentPassword) {
      return res.status(400).json({ message: 'Enter your current password to set a new one.' });
    }
    const ok = await user.correctPassword(currentPassword, user.password);
    if (!ok) return res.status(400).json({ message: 'Current password is incorrect.' });
    if (password.length < 12 || !/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/[0-9]/.test(password) || !/[^A-Za-z0-9]/.test(password)) {
      return res.status(400).json({ message: 'New password must be at least 12 characters and include upper, lower, number, and special character.' });
    }
    if (await user.isPasswordInHistory(password) || await user.correctPassword(password, user.password)) {
      return res.status(400).json({ message: 'Choose a password you have not used before.' });
    }
    user.passwordHistory = [user.password, ...(user.passwordHistory || [])].slice(0, 5);
    user.password = password;
  }

  await user.save();

  const sanitized = {
    _id: user._id,
    username: user.username,
    firstName: user.firstName,
    lastName: user.lastName,
    email: user.email,
    phone: user.phone,
    isPremium: user.isPremium,
    emailVerified: user.emailVerified,
    needsReverify: emailChanged,
  };

  res.json(sanitized);
};
