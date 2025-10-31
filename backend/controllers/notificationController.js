const Notification = require('../models/Notification');

exports.getNotifications = async (req, res) => {
  try {
    // Fetch user-specific notifications
    const userNotifications = await Notification.find({ userId: req.user.id })
      .sort({ createdAt: -1 });

    // Fetch global notifications (incidents reported before user registration)
    const globalNotifications = await Notification.find({
      userId: null, // Global notifications have no specific userId
      createdAt: { $gte: new Date(req.user.createdAt) } // Only incidents relevant to user's timeframe
    }).sort({ createdAt: -1 });

    // Combine and sort all notifications
    const allNotifications = [...userNotifications, ...globalNotifications]
      .sort((a, b) => b.createdAt - a.createdAt);

    res.status(200).json({
      success: true,
      count: allNotifications.length,
      data: allNotifications
    });
  } catch (error) {
    console.error('Error fetching notifications:', error);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

exports.markAsRead = async (req, res) => {
  try {
    const notification = await Notification.findOneAndUpdate(
      { _id: req.params.id, userId: req.user.id },
      { isRead: true },
      { new: true }
    );

    if (!notification) {
      return res.status(404).json({ success: false, message: 'Notification not found' });
    }

    res.status(200).json({ success: true, data: notification });
  } catch (error) {
    console.error('Error marking notification as read:', error);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

exports.markAllAsRead = async (req, res) => {
  try {
    const result = await Notification.updateMany(
      { userId: req.user.id, isRead: false },
      { isRead: true }
    );

    res.status(200).json({ success: true, modifiedCount: result.modifiedCount });
  } catch (error) {
    console.error('Error marking all notifications as read:', error);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

exports.deleteNotification = async (req, res) => {
  try {
    const notification = await Notification.findOneAndDelete({
      _id: req.params.id,
      userId: req.user.id
    });

    if (!notification) {
      return res.status(404).json({ success: false, message: 'Notification not found' });
    }

    if (req.io) {
      req.io.to(`user_${req.user.id}`).emit('notification-deleted', {
        notificationId: req.params.id,
        userId: req.user.id
      });
    }

    res.status(200).json({ success: true, message: 'Notification deleted successfully' });
  } catch (error) {
    console.error('Error deleting notification:', error);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};