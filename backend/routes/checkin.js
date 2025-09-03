const express = require('express');
const { protect } = require('../middlewares/auth');
const { validateCheckin } = require('../middlewares/validation');
const {
  createCheckin,
  getUserCheckins,
  updateCheckin,
  sendAlert
} = require('../controllers/checkinController');

const router = express.Router();

router.use(protect);

router.post('/', validateCheckin, createCheckin);
router.get('/', getUserCheckins);
router.put('/:id', updateCheckin);
router.post('/:id/alert', sendAlert);

module.exports = router;