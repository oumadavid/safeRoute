const express = require('express');
const { protect } = require('../middlewares/auth');
const {
  getPremiumStatus,
  subscribePremium,
  cancelPremium
} = require('../controllers/premiumController');

const router = express.Router();

router.use(protect);

router.get('/', getPremiumStatus);
router.post('/subscribe', subscribePremium);
router.post('/cancel', cancelPremium);

module.exports = router;