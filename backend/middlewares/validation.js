const { body, validationResult } = require('express-validator');

const handleValidationErrors = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ 
      message: 'Validation failed', 
      errors: errors.array() 
    });
  }
  next();
};

const validateRegistration = [
  body('username')
    .isLength({ min: 3, max: 30 })
    .withMessage('Username must be between 3 and 30 characters')
    .isAlphanumeric()
    .withMessage('Username can only contain letters and numbers'),
  body('email')
    .isEmail()
    .withMessage('Please provide a valid email')
    .normalizeEmail(),
  body('password')
    .isLength({ min: 6 })
    .withMessage('Password must be at least 6 characters long'),
  body('firstName')
    .isLength({ min: 1, max: 50 })
    .withMessage('First name is required'),
  body('lastName')
    .isLength({ min: 1, max: 50 })
    .withMessage('Last name is required'),
  handleValidationErrors
];

const validateLogin = [
  body('email')
    .isEmail()
    .withMessage('Please provide a valid email')
    .normalizeEmail(),
  body('password')
    .notEmpty()
    .withMessage('Password is required'),
  handleValidationErrors
];

const validateRoute = [
  body('name')
    .isLength({ min: 1, max: 100 })
    .withMessage('Route name is required'),
  body('startLocation')
    .isObject()
    .withMessage('Start location is required'),
  body('endLocation')
    .isObject()
    .withMessage('End location is required'),
  body('distance')
    .isNumeric()
    .withMessage('Distance must be a number'),
  body('estimatedTime')
    .isNumeric()
    .withMessage('Estimated time must be a number'),
  handleValidationErrors
];

const validateIncident = [
  body('type')
    .isIn(['theft', 'assault', 'harassment', 'accident', 'suspicious_activity', 'other'])
    .withMessage('Valid incident type is required'),
  body('location')
    .isObject()
    .withMessage('Location is required'),
  body('description')
    .optional()
    .isLength({ max: 500 })
    .withMessage('Description cannot exceed 500 characters'),
  body('severity')
    .optional()
    .isIn(['low', 'medium', 'high', 'critical'])
    .withMessage('Valid severity level is required'),
  handleValidationErrors
];

const validateCheckin = [
  body('location')
    .isObject()
    .withMessage('Location is required'),
  body('message')
    .optional()
    .isLength({ max: 200 })
    .withMessage('Message cannot exceed 200 characters'),
  body('duration')
    .optional()
    .isNumeric()
    .withMessage('Duration must be a number'),
  handleValidationErrors
];

module.exports = {
  validateRegistration,
  validateLogin,
  validateRoute,
  validateIncident,
  validateCheckin,
  handleValidationErrors
};