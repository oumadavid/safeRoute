const express = require('express');
const { protect } = require('../middlewares/auth');
const {
  validateRegistration,
  validateLogin,
  validateForgotPassword,
  validateResetPassword,
} = require('../middlewares/validation');
const {
  loginLimiter,
  registerLimiter,
  passwordResetLimiter,
} = require('../middlewares/authRateLimiter');
const {
  register,
  verifyEmail,
  resendVerification,
  login,
  forgotPassword,
  resetPassword,
  getMe,
  refreshToken,
  verifyToken,
} = require('../controllers/authController');

const router = express.Router();

// ── Public ────────────────────────────────────────────────────────────────────
router.post('/register',            registerLimiter,      validateRegistration, register);
router.post('/login',               loginLimiter,         validateLogin,        login);
router.get( '/verify-email/:token',                                             verifyEmail);
router.post('/resend-verification',                       validateForgotPassword, resendVerification);
router.post('/forgot-password',     passwordResetLimiter, validateForgotPassword, forgotPassword);
router.post('/reset-password/:token',                     validateResetPassword,  resetPassword);
router.get( '/verify',                                                          verifyToken);

// ── Protected ─────────────────────────────────────────────────────────────────
router.get( '/me',      protect, getMe);
router.post('/refresh', protect, refreshToken);

module.exports = router;
