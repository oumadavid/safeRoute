const jwt = require('jsonwebtoken');
const User = require('../models/User');

// Middleware to protect routes (requires a valid token)
const protect = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ message: 'Not authorized. Token missing.' });
    }

    const token = authHeader.split(' ')[1];

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.id).select(
      '_id email emailVerified role isActive isPremium createdAt firstName lastName username appSettings notificationSettings'
    );

    if (!user) {
      return res.status(401).json({ message: 'Not authorized. User not found.' });
    }

    if (!user.emailVerified) {
      return res.status(403).json({
        message: 'Please verify your email before using SafeRoute.',
        code: 'EMAIL_NOT_VERIFIED',
      });
    }

    req.user = user;
    next();
  } catch (error) {
    console.error('Auth middleware error:', error.message);
    return res.status(401).json({ message: 'Not authorized. Invalid token.' });
  }
};

// Middleware that tries to authenticate but allows unauthenticated access
const optionalAuth = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;

    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.split(' ')[1];

      try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        const user = await User.findById(decoded.id).select(
          '_id email emailVerified role isActive isPremium createdAt firstName lastName username appSettings notificationSettings'
        );

        if (user) {
          req.user = user;
        }
      } catch (err) {
        console.warn('Optional auth: Invalid token.');
      }
    }

    next();
  } catch (error) {
    console.error('Optional auth middleware error:', error.message);
    next(); // continue without blocking
  }
};

module.exports = {
  protect,
  optionalAuth,
};
