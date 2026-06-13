const rateLimit = require('express-rate-limit');

// Strict per-IP limits on auth endpoints — separate from the global 100/15min limiter.

exports.loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,   // 15 minutes
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, res) => res.status(429).json({
    message: 'Too many login attempts from this IP. Please wait 15 minutes and try again.',
  }),
});

exports.registerLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,   // 1 hour
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, res) => res.status(429).json({
    message: 'Too many registration attempts from this IP. Please try again later.',
  }),
});

exports.passwordResetLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,   // 1 hour
  max: 3,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, res) => res.status(429).json({
    message: 'Too many password reset requests. Please try again in an hour.',
  }),
});
