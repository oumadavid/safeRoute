const express = require('express');
const router = express.Router();
const {
  getNotificationSettings,
  updateNotificationSettings,
  getSafetyPreferences,
  updateSafetyPreferences,
  getSavedLocations,
  addSavedLocation,
  deleteSavedLocation,
  getProfile,
  updateProfile
} = require('../controllers/userSettingsController');
const { protect } = require('../middlewares/auth');


router.get('/profile', protect, getProfile);
router.put('/profile', updateProfile);

// Notifications
router.get('/notifications', getNotificationSettings);
router.put('/notifications', updateNotificationSettings);

// Safety Preferences
router.get('/safety-preferences', getSafetyPreferences);
router.put('/safety-preferences', updateSafetyPreferences);

// Saved Locations
router.get('/saved-locations', getSavedLocations);
router.post('/saved-locations', addSavedLocation);
router.delete('/saved-locations/:id', deleteSavedLocation);

module.exports = router;
