const express = require('express');
const { protect } = require('../middlewares/auth');
const { updateProfile, deleteAccount } = require('../controllers/userController');

const router = express.Router();

router.use(protect);

router.put('/profile', updateProfile);
router.delete('/profile', deleteAccount);

module.exports = router;