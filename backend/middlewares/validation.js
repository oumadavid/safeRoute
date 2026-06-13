const { body, validationResult } = require('express-validator');

// ── Common / compromised passwords (top 100) ──────────────────────────────────
// Checked case-insensitively at registration and password-reset time.
const COMMON_PASSWORDS = new Set([
  'password','password1','password123','passw0rd','pass123','pass@123',
  '123456','1234567','12345678','123456789','1234567890','12345',
  'qwerty','qwerty123','qwertyuiop','qwerty1','qwerty12',
  'abc123','abc1234','abcdef','abcd1234',
  'iloveyou','letmein','welcome','monkey','dragon','master','sunshine',
  'princess','football','baseball','basketball','soccer','hockey',
  'superman','batman','spiderman','starwars',
  'michael','jessica','thomas','charlie','daniel','andrew','george',
  'william','robert','richard','henry','joshua','hunter',
  'ashley','nicole','hannah','amanda','bailey','maggie',
  'ninja','ranger','maverick','phoenix','shadow','matrix',
  'love123','hello123','test123','login123','admin123','user123',
  'trustno1','mustang','ferrari','harley','tigger','buster','pepper',
  'winter','summer','spring','autumn','cheese','secret','access',
  'changeme','temp123','default','master1','admin','root','toor',
  'zaq1zaq1','1q2w3e4r','asdfgh','zxcvbn','qazwsx',
  'jordan23','kobe24','123qwe','321cba','111111','000000','aaaaaa',
  '1111111','11111111','666666','123321','654321','112233',
  'monkey1','shadow1','pass1234','p@ssword','p@ss123','p@ssw0rd',
]);

// ── Helpers ───────────────────────────────────────────────────────────────────

const handleValidationErrors = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      message: 'Validation failed',
      errors: errors.array().map(e => ({ field: e.path, message: e.msg })),
    });
  }
  next();
};

/**
 * Strong password rules (applied at registration and password reset):
 * - Min 12 characters
 * - At least one uppercase letter
 * - At least one lowercase letter
 * - At least one digit
 * - At least one special character
 * - Not in common-password blocklist
 */
const strongPassword = () =>
  body('password')
    .isLength({ min: 12 })
    .withMessage('Password must be at least 12 characters long.')
    .matches(/[A-Z]/)
    .withMessage('Password must contain at least one uppercase letter.')
    .matches(/[a-z]/)
    .withMessage('Password must contain at least one lowercase letter.')
    .matches(/[0-9]/)
    .withMessage('Password must contain at least one number.')
    .matches(/[^A-Za-z0-9]/)
    .withMessage('Password must contain at least one special character (e.g. !@#$%^&*).')
    .custom(val => {
      if (COMMON_PASSWORDS.has(val.toLowerCase())) {
        throw new Error(
          'This password is too common and easily guessed. Please choose a stronger one.'
        );
      }
      return true;
    });

// ── Exported validators ───────────────────────────────────────────────────────

const validateRegistration = [
  body('username')
    .isLength({ min: 3, max: 30 })
    .withMessage('Username must be between 3 and 30 characters.')
    .isAlphanumeric()
    .withMessage('Username can only contain letters and numbers.'),
  body('email')
    .isEmail()
    .withMessage('Please provide a valid email address.')
    .normalizeEmail(),
  strongPassword(),
  body('firstName')
    .isLength({ min: 1, max: 50 })
    .withMessage('First name is required.'),
  body('lastName')
    .isLength({ min: 1, max: 50 })
    .withMessage('Last name is required.'),
  handleValidationErrors,
];

const validateLogin = [
  body('email')
    .isEmail()
    .withMessage('Please provide a valid email address.')
    .normalizeEmail(),
  body('password')
    .notEmpty()
    .withMessage('Password is required.'),
  handleValidationErrors,
];

const validateForgotPassword = [
  body('email')
    .isEmail()
    .withMessage('Please provide a valid email address.')
    .normalizeEmail(),
  handleValidationErrors,
];

const validateResetPassword = [
  strongPassword(),
  handleValidationErrors,
];

const validateRoute = [
  body('name').isLength({ min: 1, max: 100 }).withMessage('Route name is required.'),
  body('startLocation').isObject().withMessage('Start location is required.'),
  body('endLocation').isObject().withMessage('End location is required.'),
  body('distance').isNumeric().withMessage('Distance must be a number.'),
  body('estimatedTime').isNumeric().withMessage('Estimated time must be a number.'),
  handleValidationErrors,
];

const validateIncident = [
  body('type')
    .isIn(['theft', 'assault', 'harassment', 'accident', 'suspicious_activity', 'other'])
    .withMessage('Valid incident type is required.'),
  body('location').isObject().withMessage('Location is required.'),
  body('description').optional().isLength({ max: 500 }).withMessage('Description cannot exceed 500 characters.'),
  body('severity').optional().isIn(['low', 'medium', 'high', 'critical']).withMessage('Valid severity level is required.'),
  handleValidationErrors,
];

const validateCheckin = [
  body('location').isObject().withMessage('Location is required.'),
  body('message').optional().isLength({ max: 200 }).withMessage('Message cannot exceed 200 characters.'),
  body('duration').optional().isNumeric().withMessage('Duration must be a number.'),
  handleValidationErrors,
];

module.exports = {
  validateRegistration,
  validateLogin,
  validateForgotPassword,
  validateResetPassword,
  validateRoute,
  validateIncident,
  validateCheckin,
  handleValidationErrors,
};
