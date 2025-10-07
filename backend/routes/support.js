const express = require('express');
const router = express.Router();
const { protect } = require('../middlewares/auth');
const { createTicket } = require('../controllers/supportController');

router.post('/', protect, createTicket);

module.exports = router;
