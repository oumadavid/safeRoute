const Notification = require('../models/Notification');

const serializeNotification = (notification, userId) => {
  const item = notification.toObject ? notification.toObject() : notification;
  const readBy = (item.readBy || []).map((id) => id.toString());
  const isGlobal = !item.userId;

  return {
    ...item,
    isRead: isGlobal ? readBy.includes(userId.toString()) : !!item.isRead,
  };
};

exports.getNotification = async (req, res) => {
  try {
    const notification = await Notification.findOne({
      _id: req.params.id,
      $or: [
        { userId: req.user.id },
        {
          userId: null,
          createdAt: { $gte: new Date(req.user.createdAt) },
          deletedBy: { $ne: req.user._id },
        },
      ],
    });

    if (!notification) {
      return res.status(404).json({ success: false, message: 'Notification not found' });
    }

    res.status(200).json({
      success: true,
      data: serializeNotification(notification, req.user.id),
    });
  } catch (error) {
    console.error('Error fetching notification:', error);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

exports.getUnreadCount = async (req, res) => {
  try {
    const userId = req.user.id;
    const [personal, global] = await Promise.all([
      Notification.countDocuments({ userId, isRead: false }),
      Notification.countDocuments({
        userId: null,
        createdAt: { $gte: new Date(req.user.createdAt) },
        deletedBy: { $ne: userId },
        readBy: { $ne: userId },
      }),
    ]);

    res.status(200).json({ success: true, unread: personal + global });
  } catch (error) {
    console.error('Error counting unread notifications:', error);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

exports.getNotifications = async (req, res) => {
  try {
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 30, 1), 100);
    const skip = (page - 1) * limit;
    const userId = req.user.id;

    const query = {
      $or: [
        { userId },
        {
          userId: null,
          createdAt: { $gte: new Date(req.user.createdAt) },
          deletedBy: { $ne: userId },
        },
      ],
    };

    const [notifications, total] = await Promise.all([
      Notification.find(query).sort({ createdAt: -1 }).skip(skip).limit(limit),
      Notification.countDocuments(query),
    ]);

    const data = notifications.map((notification) => serializeNotification(notification, userId));

    res.status(200).json({
      success: true,
      count: data.length,
      total,
      page,
      limit,
      hasMore: skip + data.length < total,
      data,
    });
  } catch (error) {
    console.error('Error fetching notifications:', error);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

exports.markAsRead = async (req, res) => {
  try {
    const notification = await Notification.findOne({
      _id: req.params.id,
      $or: [
        { userId: req.user.id },
        { userId: null, deletedBy: { $ne: req.user.id } },
      ],
    });

    if (!notification) {
      return res.status(404).json({ success: false, message: 'Notification not found' });
    }

    if (notification.userId) {
      notification.isRead = true;
    } else {
      notification.readBy.addToSet(req.user._id);
    }

    await notification.save();

    res.status(200).json({ success: true, data: serializeNotification(notification, req.user.id) });
  } catch (error) {
    console.error('Error marking notification as read:', error);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

exports.markAsUnread = async (req, res) => {
  try {
    const notification = await Notification.findOne({
      _id: req.params.id,
      $or: [
        { userId: req.user.id },
        { userId: null, deletedBy: { $ne: req.user.id } },
      ],
    });

    if (!notification) {
      return res.status(404).json({ success: false, message: 'Notification not found' });
    }

    if (notification.userId) {
      notification.isRead = false;
    } else {
      notification.readBy.pull(req.user._id);
    }

    await notification.save();

    res.status(200).json({ success: true, data: serializeNotification(notification, req.user.id) });
  } catch (error) {
    console.error('Error marking notification as unread:', error);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

exports.markAllAsRead = async (req, res) => {
  try {
    const [userResult, globalResult] = await Promise.all([
      Notification.updateMany(
        { userId: req.user.id, isRead: false },
        { isRead: true }
      ),
      Notification.updateMany(
        {
          userId: null,
          createdAt: { $gte: new Date(req.user.createdAt) },
          readBy: { $ne: req.user._id },
          deletedBy: { $ne: req.user._id },
        },
        { $addToSet: { readBy: req.user._id } }
      ),
    ]);

    res.status(200).json({
      success: true,
      modifiedCount: userResult.modifiedCount + globalResult.modifiedCount,
    });
  } catch (error) {
    console.error('Error marking all notifications as read:', error);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

exports.deleteNotification = async (req, res) => {
  try {
    const notification = await Notification.findOne({
      _id: req.params.id,
      $or: [
        { userId: req.user.id },
        { userId: null, deletedBy: { $ne: req.user.id } },
      ],
    });

    if (!notification) {
      return res.status(404).json({ success: false, message: 'Notification not found' });
    }

    if (notification.userId) {
      await Notification.deleteOne({ _id: notification._id });
    } else {
      notification.deletedBy.addToSet(req.user._id);
      await notification.save();
    }

    if (req.io) {
      req.io.to(`user-${req.user.id}`).emit('notification-deleted', {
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

exports.bulkUpdate = async (req, res) => {
  try {
    const { ids, action } = req.body;
    if (!Array.isArray(ids) || ids.length === 0 || ids.length > 100) {
      return res.status(400).json({ success: false, message: 'Provide 1–100 notification ids.' });
    }
    if (!['read', 'delete'].includes(action)) {
      return res.status(400).json({ success: false, message: 'action must be read or delete' });
    }

    const userId = req.user.id;
    const owned = { _id: { $in: ids }, userId };
    const global = { _id: { $in: ids }, userId: null, deletedBy: { $ne: userId } };

    if (action === 'read') {
      await Promise.all([
        Notification.updateMany(owned, { isRead: true }),
        Notification.updateMany(global, { $addToSet: { readBy: req.user._id } }),
      ]);
    } else {
      await Promise.all([
        Notification.deleteMany(owned),
        Notification.updateMany(global, { $addToSet: { deletedBy: req.user._id } }),
      ]);
      if (req.io) {
        ids.forEach((id) => {
          req.io.to(`user-${userId}`).emit('notification-deleted', {
            notificationId: id,
            userId,
          });
        });
      }
    }

    res.status(200).json({ success: true });
  } catch (error) {
    console.error('Error bulk-updating notifications:', error);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};
