const express = require('express');
const { protect } = require('../middlewares/auth');
const { searchLocations, logVisit } = require('../controllers/locationController');

const router = express.Router();

router.get('/search', protect, searchLocations);
router.post('/log-visit', protect, logVisit);

module.exports = router;
