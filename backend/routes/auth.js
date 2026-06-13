const express = require('express');
const { protect } = require('../middlewares/auth');
const { validateRegistration, validateLogin } = require('../middlewares/validation');
const { register, login, getMe, refreshToken, verifyToken } = require('../controllers/authController');

const router = express.Router();

router.post('/register', validateRegistration, register);
router.post('/login', validateLogin, login);
router.get('/verify', verifyToken);
router.get('/me', protect, getMe);
router.post('/refresh', protect, refreshToken);

console.log('register:', register);
console.log('login:', login);
console.log('getMe:', getMe);
console.log('verifyToken:', verifyToken);


module.exports = router;