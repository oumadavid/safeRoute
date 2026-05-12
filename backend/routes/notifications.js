const express = require('express');
const { protect } = require('../middlewares/auth');
const {
  getNotification,
  getNotifications,
  markAsRead,
  markAsUnread,
  markAllAsRead,
  deleteNotification
} = require('../controllers/notificationController');

const router = express.Router();

router.use(protect);

router.get('/:id', getNotification);
router.get('/', getNotifications);
router.put('/read-all', markAllAsRead);
router.put('/:id/read', markAsRead);
router.put('/:id/unread', markAsUnread);
router.delete('/:id', deleteNotification);

module.exports = router;
