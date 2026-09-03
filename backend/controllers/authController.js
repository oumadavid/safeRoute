const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const emailService = require('../services/emailService');

// ── Helpers ───────────────────────────────────────────────────────────────────

const generateSecureToken = () => {
  const raw = crypto.randomBytes(32).toString('hex');
  const hashed = crypto.createHash('sha256').update(raw).digest('hex');
  return { raw, hashed };
};

const generateToken = (id) =>
  jwt.sign({ id }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '15d',
  });

const parseDurationMs = (value, fallbackMs) => {
  if (!value) return fallbackMs;
  const match = String(value).trim().match(/^(\d+)\s*([smhd])$/i);
  if (!match) return fallbackMs;
  const n = Number(match[1]);
  const multipliers = { s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000 };
  return n * multipliers[match[2].toLowerCase()];
};

const REFRESH_EXPIRES_MS = parseDurationMs(
  process.env.JWT_REFRESH_EXPIRES_IN,
  90 * 24 * 60 * 60 * 1000 // 90 days
);

const issueTokenPair = async (user) => {
  const token = generateToken(user._id);
  const { raw, hashed } = generateSecureToken();
  await User.updateOne(
    { _id: user._id },
    {
      $set: {
        refreshTokenHash: hashed,
        refreshTokenExpires: new Date(Date.now() + REFRESH_EXPIRES_MS),
      },
    }
  );
  return { token, refreshToken: raw };
};

/** Artificial delay proportional to failed attempts — slows credential stuffing
 *  even before the hard lockout kicks in. Capped at 3 s to avoid tying up the
 *  event loop for too long. */
const progressiveDelay = (attempts) =>
  new Promise((r) => setTimeout(r, Math.min(attempts * 400, 3000)));

const safeUserPayload = (user, token) => ({
  _id: user._id,
  username: user.username,
  email: user.email,
  firstName: user.firstName,
  lastName: user.lastName,
  phone: user.phone,
  role: user.role,
  isPremium: user.isPremium,
  isActive: user.isActive,
  emailVerified: user.emailVerified,
  emergencyContacts: user.emergencyContacts,
  ...(token && { token }),
});

// ── Register ──────────────────────────────────────────────────────────────────

const register = async (req, res) => {
  try {
    const { username, email, password, firstName, lastName, phone } = req.body;

    const existing = await User.findOne({ $or: [{ email }, { username }] })
      .select('+emailVerificationToken +emailVerificationExpires');
    if (existing) {
      if (!existing.emailVerified && existing.email === email) {
        const { raw, hashed } = generateSecureToken();
        existing.emailVerificationToken = hashed;
        existing.emailVerificationExpires = new Date(Date.now() + 24 * 60 * 60 * 1000);
        await existing.save({ validateBeforeSave: false });
        const verifyURL = `${process.env.CLIENT_URL}/verify-email/${raw}`;
        try {
          await emailService.sendVerificationEmail(existing.email, existing.firstName, verifyURL);
        } catch (emailErr) {
          console.error('Failed to resend verification email:', emailErr.message);
        }
        return res.status(201).json({
          message: 'Account created. Please check your email to verify your account before signing in.',
          email: existing.email,
          code: 'VERIFICATION_REQUIRED',
        });
      }
      return res.status(400).json({ message: 'An account with that email or username already exists.' });
    }

    const user = await User.create({ username, email, password, firstName, lastName, phone });

    // Generate and store email verification token
    const { raw, hashed } = generateSecureToken();
    user.emailVerificationToken = hashed;
    user.emailVerificationExpires = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 hours
    await user.save({ validateBeforeSave: false });

    const verifyURL = `${process.env.CLIENT_URL}/verify-email/${raw}`;

    // Do not sign the user in until they verify their email.
    try {
      await emailService.sendVerificationEmail(user.email, user.firstName, verifyURL);
    } catch (emailErr) {
      console.error('Failed to send verification email:', emailErr.message);
      // Account is created; they can resend from the check-email screen
    }

    res.status(201).json({
      message: 'Account created. Please check your email to verify your account before signing in.',
      email: user.email,
      code: 'VERIFICATION_REQUIRED',
    });
  } catch (error) {
    console.error('Registration error:', error);
    res.status(500).json({ message: 'Server error during registration.' });
  }
};

// ── Verify email ──────────────────────────────────────────────────────────────

const verifyEmail = async (req, res) => {
  try {
    const hashed = crypto.createHash('sha256').update(req.params.token).digest('hex');

    const user = await User.findOne({
      emailVerificationToken: hashed,
      emailVerificationExpires: { $gt: Date.now() },
    }).select('+emailVerificationToken +emailVerificationExpires');

    if (!user) {
      return res.status(400).json({ message: 'Verification link is invalid or has expired. Please request a new one.' });
    }

    user.emailVerified = true;
    user.emailVerificationToken = undefined;
    user.emailVerificationExpires = undefined;
    await user.save({ validateBeforeSave: false });

    res.json({ message: 'Email verified successfully. You can now log in.' });
  } catch (error) {
    console.error('Verify email error:', error);
    res.status(500).json({ message: 'Server error during email verification.' });
  }
};

// ── Resend verification ───────────────────────────────────────────────────────

const resendVerification = async (req, res) => {
  // Always return the same message to prevent account enumeration
  const generic = () =>
    res.json({ message: 'If that email is registered and unverified, a new link has been sent.' });

  try {
    const user = await User.findOne({
      email: req.body.email,
      emailVerified: false,
    }).select('+emailVerificationToken +emailVerificationExpires');

    if (!user) return generic();

    const { raw, hashed } = generateSecureToken();
    user.emailVerificationToken = hashed;
    user.emailVerificationExpires = new Date(Date.now() + 24 * 60 * 60 * 1000);
    await user.save({ validateBeforeSave: false });

    const verifyURL = `${process.env.CLIENT_URL}/verify-email/${raw}`;
    await emailService.sendVerificationEmail(user.email, user.firstName, verifyURL);

    return generic();
  } catch (error) {
    console.error('Resend verification error:', error);
    return generic();
  }
};

// ── Login ─────────────────────────────────────────────────────────────────────

const login = async (req, res) => {
  try {
    const { email, password } = req.body;

    const user = await User.findOne({ email }).select('+passwordHistory');

    // Account lockout check — respond before doing any expensive work
    if (user && user.isLocked) {
      const remainingMs = user.lockUntil - Date.now();
      const remainingMins = Math.ceil(remainingMs / 60000);
      return res.status(423).json({
        message: `Account temporarily locked due to too many failed login attempts. Try again in ${remainingMins} minute${remainingMins !== 1 ? 's' : ''}.`,
      });
    }

    // Validate credentials
    const passwordOk = user && (await user.correctPassword(password, user.password));

    if (!user || !passwordOk) {
      if (user) {
        await user.incrementLoginAttempts();
        await progressiveDelay(user.loginAttempts);
      }
      // Generic message — do NOT reveal whether the email exists
      return res.status(401).json({ message: 'Invalid email or password.' });
    }

    // Email verification gate
    if (!user.emailVerified) {
      return res.status(403).json({
        message: 'Please verify your email before logging in. Check your inbox or request a new verification link.',
        code: 'EMAIL_NOT_VERIFIED',
      });
    }

    // Successful login — clear lockout counters
    await user.clearLoginAttempts();
    await User.findByIdAndUpdate(user._id, { lastActive: new Date() });

    const { token, refreshToken } = await issueTokenPair(user);
    console.log('✅ Login successful:', email, '— Role:', user.role);
    res.json({ ...safeUserPayload(user, token), refreshToken });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ message: 'Server error during login.' });
  }
};

// ── Forgot password ───────────────────────────────────────────────────────────

const forgotPassword = async (req, res) => {
  // Same response regardless of whether the account exists — prevents enumeration
  const generic = () =>
    res.json({ message: 'If an account with that email exists, a password reset link has been sent.' });

  try {
    const user = await User.findOne({ email: req.body.email });
    if (!user) return generic();

    const { raw, hashed } = generateSecureToken();
    user.passwordResetToken = hashed;
    user.passwordResetExpires = new Date(Date.now() + 60 * 60 * 1000); // 1 hour
    await user.save({ validateBeforeSave: false });

    const resetURL = `${process.env.CLIENT_URL}/reset-password/${raw}`;

    try {
      await emailService.sendPasswordResetEmail(user.email, user.firstName, resetURL);
    } catch (emailErr) {
      // Roll back tokens so the user can retry
      user.passwordResetToken = undefined;
      user.passwordResetExpires = undefined;
      await user.save({ validateBeforeSave: false });
      console.error('Failed to send reset email:', emailErr.message);
      return res.status(500).json({ message: 'Failed to send reset email. Please try again later.' });
    }

    return generic();
  } catch (error) {
    console.error('Forgot password error:', error);
    return generic();
  }
};

// ── Reset password ────────────────────────────────────────────────────────────

const resetPassword = async (req, res) => {
  try {
    const hashed = crypto.createHash('sha256').update(req.params.token).digest('hex');

    const user = await User.findOne({
      passwordResetToken: hashed,
      passwordResetExpires: { $gt: Date.now() },
    }).select('+passwordResetToken +passwordResetExpires +passwordHistory');

    if (!user) {
      return res.status(400).json({ message: 'Reset link is invalid or has expired. Please request a new one.' });
    }

    // Password reuse check
    const isReused = await user.isPasswordInHistory(req.body.password);
    if (isReused) {
      return res.status(400).json({
        message: 'You cannot reuse a recent password. Please choose a different one.',
      });
    }

    // Archive current hash before overwriting
    user.passwordHistory = [user.password, ...(user.passwordHistory || [])].slice(0, 5);

    // Update password (pre-save hook will hash it)
    user.password = req.body.password;
    user.passwordResetToken = undefined;
    user.passwordResetExpires = undefined;
    // Also clear any active lockout so the user can log in immediately
    user.loginAttempts = 0;
    user.lockUntil = undefined;

    await user.save();
    await User.updateOne(
      { _id: user._id },
      { $unset: { refreshTokenHash: 1, refreshTokenExpires: 1 } }
    );

    res.json({ message: 'Password reset successfully. You can now log in with your new password.' });
  } catch (error) {
    console.error('Reset password error:', error);
    res.status(500).json({ message: 'Server error resetting password.' });
  }
};

// ── Get current user ──────────────────────────────────────────────────────────

const getMe = async (req, res) => {
  try {
    const user = await User.findById(req.user._id || req.user.id).select('-password');
    if (!user) return res.status(404).json({ message: 'User not found.' });

    console.log('✅ getMe called for:', user.email, '— Role:', user.role);
    res.json({
      _id: user._id,
      username: user.username,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      phone: user.phone,
      role: user.role,
      isPremium: user.isPremium,
      isActive: user.isActive,
      emailVerified: user.emailVerified,
      emergencyContacts: user.emergencyContacts,
      savedLocations: user.savedLocations,
      preferences: user.preferences,
      notificationSettings: user.notificationSettings,
    });
  } catch (error) {
    console.error('Get user error:', error);
    res.status(500).json({ message: 'Server error.' });
  }
};

// ── Refresh token ─────────────────────────────────────────────────────────────
// Accepts a long-lived refresh token (preferred) OR a still-valid access token
// so existing sessions can be upgraded without forcing a re-login.

const refreshToken = async (req, res) => {
  try {
    const raw = req.body?.refreshToken;

    if (raw) {
      const hashed = crypto.createHash('sha256').update(raw).digest('hex');
      const user = await User.findOne({
        refreshTokenHash: hashed,
        refreshTokenExpires: { $gt: Date.now() },
      }).select('+refreshTokenHash +refreshTokenExpires');

      if (!user || user.isActive === false) {
        return res.status(401).json({ message: 'Session expired. Please log in again.' });
      }

      if (!user.emailVerified) {
        return res.status(403).json({
          message: 'Please verify your email before using SafeRoute.',
          code: 'EMAIL_NOT_VERIFIED',
        });
      }

      const pair = await issueTokenPair(user);
      return res.json(pair);
    }

    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const decoded = jwt.verify(authHeader.split(' ')[1], process.env.JWT_SECRET);
      const user = await User.findById(decoded.id);
      if (!user || user.isActive === false) {
        return res.status(401).json({ message: 'Session expired. Please log in again.' });
      }

      if (!user.emailVerified) {
        return res.status(403).json({
          message: 'Please verify your email before using SafeRoute.',
          code: 'EMAIL_NOT_VERIFIED',
        });
      }
      const pair = await issueTokenPair(user);
      return res.json(pair);
    }

    return res.status(401).json({ message: 'Refresh token missing.' });
  } catch (error) {
    console.error('Token refresh error:', error.message);
    return res.status(401).json({ message: 'Could not refresh session. Please log in again.' });
  }
};

// ── Logout (invalidate refresh token) ─────────────────────────────────────────

const logout = async (req, res) => {
  try {
    const raw = req.body?.refreshToken;
    if (raw) {
      const hashed = crypto.createHash('sha256').update(raw).digest('hex');
      await User.updateOne(
        { refreshTokenHash: hashed },
        { $unset: { refreshTokenHash: 1, refreshTokenExpires: 1 } }
      );
    }
    res.json({ message: 'Logged out.' });
  } catch (error) {
    console.error('Logout error:', error.message);
    res.json({ message: 'Logged out.' });
  }
};

// ── Verify token ──────────────────────────────────────────────────────────────

const verifyToken = async (req, res) => {
  try {
    const token = req.headers.authorization?.split(' ')[1];
    if (!token) return res.status(401).json({ valid: false, message: 'No token provided.' });

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.id).select('-password');
    if (!user) return res.status(401).json({ valid: false, message: 'User not found.' });

    res.json({
      valid: true,
      user: { _id: user._id, username: user.username, email: user.email, role: user.role, isPremium: user.isPremium, isActive: user.isActive },
    });
  } catch {
    res.status(401).json({ valid: false, message: 'Invalid token.' });
  }
};

module.exports = {
  register,
  verifyEmail,
  resendVerification,
  login,
  forgotPassword,
  resetPassword,
  getMe,
  refreshToken,
  logout,
  verifyToken,
};
