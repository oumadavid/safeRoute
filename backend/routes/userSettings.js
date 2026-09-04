const express = require('express');
const router = express.Router();
const {
  getNotificationSettings,
  updateNotificationSettings,
  getPreferences,
  updatePreferences,
  getSavedLocations,
  addSavedLocation,
  deleteSavedLocation,
  getProfile,
  updateProfile,
  getAppSettings,
  updateAppSettings,
  pingLocation,
} = require('../controllers/userSettingsController');
const { protect } = require('../middlewares/auth');

router.use(protect);

router.get('/profile', getProfile);
router.put('/profile', updateProfile);

// App Preferences and Privacy
router.get('/settings', getAppSettings);
router.put('/settings', updateAppSettings);
router.post('/location', pingLocation);

// Notifications
router.get('/notifications', getNotificationSettings);
router.put('/notifications', updateNotificationSettings);

// Safety Preferences
router.get('/preferences', getPreferences);
router.put('/preferences', updatePreferences);
router.get('/safety-preferences', getPreferences);
router.put('/safety-preferences', updatePreferences);

// Saved Locations
router.get('/locations', getSavedLocations);
router.post('/locations', addSavedLocation);
router.delete('/locations/:id', deleteSavedLocation);
router.get('/saved-locations', getSavedLocations);
router.post('/saved-locations', addSavedLocation);
router.delete('/saved-locations/:id', deleteSavedLocation);

module.exports = router;
