const express = require('express');
const router = express.Router();
const { protect } = require('../middlewares/auth');
const User = require('../models/User');
const Incident = require('../models/Incident');
const Notification = require('../models/Notification');

const PENDING_INCIDENT_STATUSES = ['pending', 'pending_verification', 'pending_review'];
const ADMIN_HEATMAP_STATUSES = [
  ...PENDING_INCIDENT_STATUSES,
  'under_investigation',
  'verified',
  'approved',
  'hotspot_confirmed'
];

// Admin authorization middleware
const isAdmin = async (req, res, next) => {
  try {
    if (!req.user) {
      return res.status(401).json({ message: 'Not authenticated' });
    }

    const user = await User.findById(req.user.id || req.user._id);
    
    if (!user || user.role !== 'admin') {
      return res.status(403).json({ 
        message: 'Access denied. Admin privileges required.',
        userRole: user?.role || 'none'
      });
    }

    next();
  } catch (error) {
    console.error('Admin middleware error:', error);
    res.status(500).json({ message: 'Authorization error' });
  }
};

// 📊 DASHBOARD OVERVIEW
router.get('/dashboard', protect, isAdmin, async (req, res) => {
  try {
    const [
      totalUsers,
      activeUsers,
      totalIncidents,
      activeIncidents,
      resolvedIncidents,
      totalRoutes,
      recentActivity
    ] = await Promise.all([
      User.countDocuments(),
      User.countDocuments({ lastActive: { $gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) } }),
      Incident.countDocuments(),
      Incident.countDocuments({ status: { $in: [...PENDING_INCIDENT_STATUSES, 'under_investigation', 'active'] } }),
      Incident.countDocuments({ status: 'resolved' }),
      Incident.aggregate([
        {
          $group: {
            _id: '$userId',
            routeCount: { $sum: 1 }
          }
        },
        {
          $group: {
            _id: null,
            totalRoutes: { $sum: '$routeCount' }
          }
        }
      ]),
      // Recent activity
      Incident.find()
        .sort({ createdAt: -1 })
        .limit(10)
        .populate('userId', 'name email')
    ]);

    const [
      pendingIncidents,
      verifiedIncidents,
      hotspotIncidents,
      rejectedIncidents
    ] = await Promise.all([
      Incident.countDocuments({ status: { $in: PENDING_INCIDENT_STATUSES } }),
      Incident.countDocuments({ status: { $in: ['verified', 'approved'] } }),
      Incident.countDocuments({ status: 'hotspot_confirmed' }),
      Incident.countDocuments({ status: 'rejected' })
    ]);

    // User growth (last 30 days)
    const userGrowth = await User.aggregate([
      {
        $match: {
          createdAt: { $gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) }
        }
      },
      {
        $group: {
          _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } },
          count: { $sum: 1 }
        }
      },
      {
        $sort: { _id: 1 }
      }
    ]);

    // Incident trends (last 7 days)
    const incidentTrends = await Incident.aggregate([
      {
        $match: {
          createdAt: { $gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) }
        }
      },
      {
        $group: {
          _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } },
          count: { $sum: 1 }
        }
      },
      {
        $sort: { _id: 1 }
      }
    ]);

    res.json({
      success: true,
      data: {
        overview: {
          totalUsers,
          activeUsers,
          totalIncidents,
          activeIncidents,
          resolvedIncidents,
          pendingIncidents,
          verifiedIncidents,
          hotspotIncidents,
          rejectedIncidents,
          totalRoutes: totalRoutes[0]?.totalRoutes || 0
        },
        userGrowth,
        incidentTrends,
        recentActivity
      }
    });
  } catch (error) {
    console.error('Admin dashboard error:', error);
    res.status(500).json({ message: 'Failed to fetch dashboard data' });
  }
});

// 👥 USER MANAGEMENT
router.get('/users', protect, isAdmin, async (req, res) => {
  try {
    const { page = 1, limit = 20, search, role, status } = req.query;
    
    const query = {};
    if (search) {
      query.$or = [
        { name: { $regex: search, $options: 'i' } },
        { email: { $regex: search, $options: 'i' } }
      ];
    }
    if (role) query.role = role;
    if (status === 'active') {
      query.lastActive = { $gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) };
    }

    const users = await User.find(query)
      .select('-password')
      .sort({ createdAt: -1 })
      .limit(limit * 1)
      .skip((page - 1) * limit);

    const total = await User.countDocuments(query);

    res.json({
      success: true,
      data: users,
      pagination: {
        total,
        page: parseInt(page),
        pages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    console.error('Get users error:', error);
    res.status(500).json({ message: 'Failed to fetch users' });
  }
});

// 👤 GET SINGLE USER
router.get('/users/:id', protect, isAdmin, async (req, res) => {
  try {
    const user = await User.findById(req.params.id).select('-password');
    
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    // Get user's incidents
    const incidents = await Incident.find({ userId: req.params.id })
      .sort({ createdAt: -1 })
      .limit(10);

    // Get user stats
    const stats = {
      totalIncidents: await Incident.countDocuments({ userId: req.params.id }),
      activeIncidents: await Incident.countDocuments({ userId: req.params.id, status: 'active' }),
      resolvedIncidents: await Incident.countDocuments({ userId: req.params.id, status: 'resolved' })
    };

    res.json({
      success: true,
      data: {
        user,
        incidents,
        stats
      }
    });
  } catch (error) {
    console.error('Get user error:', error);
    res.status(500).json({ message: 'Failed to fetch user' });
  }
});

// ✏️ UPDATE USER
router.put('/users/:id', protect, isAdmin, async (req, res) => {
  try {
    const { name, email, role, isActive } = req.body;
    
    const updateData = {};
    if (name) updateData.name = name;
    if (email) updateData.email = email;
    if (role) updateData.role = role;
    if (typeof isActive !== 'undefined') updateData.isActive = isActive;

    const user = await User.findByIdAndUpdate(
      req.params.id,
      updateData,
      { new: true, runValidators: true }
    ).select('-password');

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    res.json({
      success: true,
      data: user,
      message: 'User updated successfully'
    });
  } catch (error) {
    console.error('Update user error:', error);
    res.status(500).json({ message: 'Failed to update user' });
  }
});

// 🗑️ DELETE USER
router.delete('/users/:id', protect, isAdmin, async (req, res) => {
  try {
    const user = await User.findById(req.params.id);
    
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    // Prevent deleting admins
    if (user.role === 'admin' && user._id.toString() !== req.user.id.toString()) {
      return res.status(403).json({ message: 'Cannot delete other admin users' });
    }

    await User.findByIdAndDelete(req.params.id);

    res.json({
      success: true,
      message: 'User deleted successfully'
    });
  } catch (error) {
    console.error('Delete user error:', error);
    res.status(500).json({ message: 'Failed to delete user' });
  }
});

// 🚨 INCIDENT MANAGEMENT
router.get('/incidents', protect, isAdmin, async (req, res) => {
  try {
    const { page = 1, limit = 20, type, severity, status } = req.query;
    
    const query = {};
    if (type) query.type = type;
    if (severity) query.severity = severity;
    if (status) {
      query.status = status === 'pending' ? { $in: PENDING_INCIDENT_STATUSES } : status;
    }

    const incidents = await Incident.find(query)
      .populate('userId', 'name email')
      .sort({ createdAt: -1 })
      .limit(limit * 1)
      .skip((page - 1) * limit);

    const total = await Incident.countDocuments(query);

    res.json({
      success: true,
      data: incidents,
      pagination: {
        total,
        page: parseInt(page),
        pages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    console.error('Get incidents error:', error);
    res.status(500).json({ message: 'Failed to fetch incidents' });
  }
});

router.get('/incidents/map', protect, isAdmin, async (req, res) => {
  try {
    const { status } = req.query;
    const query = {};

    if (status) {
      const statusList = String(status)
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean);

      if (statusList.length > 0) {
        query.status = { $in: statusList.includes('pending')
          ? Array.from(new Set([...statusList, ...PENDING_INCIDENT_STATUSES]))
          : statusList
        };
      }
    } else {
      query.status = { $in: ADMIN_HEATMAP_STATUSES };
    }

    const incidents = await Incident.find(query)
      .select('_id type severity status isHotspot location createdAt')
      .sort({ createdAt: -1 })
      .limit(500);

    res.json({
      success: true,
      data: incidents
    });
  } catch (error) {
    console.error('Get incident map data error:', error);
    res.status(500).json({ message: 'Failed to fetch incident map data' });
  }
});

// 📝 UPDATE INCIDENT STATUS
router.put('/incidents/:id', protect, isAdmin, async (req, res) => {
  try {
    const { status, notes, isHotspot, hotspotLabel } = req.body;
    
    const incident = await Incident.findById(req.params.id);
    
    if (!incident) {
      return res.status(404).json({ message: 'Incident not found' });
    }

    if (notes) incident.adminNotes = notes;
    if (typeof isHotspot === 'boolean') incident.isHotspot = isHotspot;
    if (typeof hotspotLabel === 'string') incident.hotspotLabel = hotspotLabel;
    incident.updatedBy = req.user.id;
    incident.reviewedBy = req.user.id;
    incident.reviewedAt = new Date();

    if (status === 'under_investigation') {
      incident.status = 'under_investigation';
      incident.isVerified = false;
    } else if (status === 'verified' || status === 'approved') {
      incident.status = 'verified';
      incident.isVerified = true;
    } else if (status === 'rejected') {
      incident.status = 'rejected';
      incident.isVerified = false;
      incident.isHotspot = false;
    } else if (status === 'resolved') {
      incident.status = 'resolved';
    } else if (status) {
      incident.status = status;
    }

    if (isHotspot === true) {
      incident.status = 'hotspot_confirmed';
      incident.isVerified = true;
    }

    await incident.save();

    if (req.io && ['verified', 'approved', 'hotspot_confirmed'].includes(incident.status)) {
      req.io.emit('new-incident', {
        incident: {
          _id: incident._id,
          type: incident.type,
          description: incident.description,
          severity: incident.severity,
          status: incident.status,
          location: incident.location,
          createdAt: incident.createdAt
        }
      });
    }

    // Notify user if incident is resolved
    if (status === 'resolved' && incident.userId) {
      const notification = new Notification({
        userId: incident.userId,
        type: 'incident_resolved',
        title: 'Incident Resolved',
        message: `Your ${incident.type} incident report has been resolved by the admin team.`,
        relatedId: incident._id
      });
      await notification.save();

      // Emit real-time notification
      if (req.io) {
        req.io.to(`user-${incident.userId}`).emit('new-notification', notification);
      }
    }

    res.json({
      success: true,
      data: incident,
      message: 'Incident updated successfully'
    });
  } catch (error) {
    console.error('Update incident error:', error);
    res.status(500).json({ message: 'Failed to update incident' });
  }
});

// 🗑️ DELETE INCIDENT
router.delete('/incidents/:id', protect, isAdmin, async (req, res) => {
  try {
    const incident = await Incident.findByIdAndDelete(req.params.id);
    
    if (!incident) {
      return res.status(404).json({ message: 'Incident not found' });
    }

    res.json({
      success: true,
      message: 'Incident deleted successfully'
    });
  } catch (error) {
    console.error('Delete incident error:', error);
    res.status(500).json({ message: 'Failed to delete incident' });
  }
});

// 📢 SEND BROADCAST NOTIFICATION
router.post('/broadcast', protect, isAdmin, async (req, res) => {
  try {
    const { title, message, type = 'system', targetRole } = req.body;

    if (!title || !message) {
      return res.status(400).json({ message: 'Title and message are required' });
    }

    // Get target users
    const query = targetRole ? { role: targetRole } : {};
    const users = await User.find(query).select('_id');

    // Create notifications for all users
    const notifications = users.map(user => ({
      userId: user._id,
      type,
      title,
      message,
      isRead: false
    }));

    await Notification.insertMany(notifications);

    // Emit real-time notifications
    if (req.io) {
      users.forEach(user => {
        req.io.to(`user-${user._id}`).emit('new-notification', {
          type,
          title,
          message
        });
      });
    }

    res.json({
      success: true,
      message: `Broadcast sent to ${users.length} users`
    });
  } catch (error) {
    console.error('Broadcast error:', error);
    res.status(500).json({ message: 'Failed to send broadcast' });
  }
});

// 📊 ANALYTICS & REPORTS
router.get('/reports/users', protect, isAdmin, async (req, res) => {
  try {
    const { startDate, endDate } = req.query;
    
    const match = {};
    if (startDate && endDate) {
      match.createdAt = {
        $gte: new Date(startDate),
        $lte: new Date(endDate)
      };
    }

    const report = await User.aggregate([
      { $match: match },
      {
        $group: {
          _id: {
            year: { $year: '$createdAt' },
            month: { $month: '$createdAt' },
            day: { $dayOfMonth: '$createdAt' }
          },
          count: { $sum: 1 }
        }
      },
      { $sort: { '_id.year': 1, '_id.month': 1, '_id.day': 1 } }
    ]);

    res.json({
      success: true,
      data: report
    });
  } catch (error) {
    console.error('User report error:', error);
    res.status(500).json({ message: 'Failed to generate report' });
  }
});

router.get('/reports/incidents', protect, isAdmin, async (req, res) => {
  try {
    const { startDate, endDate } = req.query;
    
    const match = {};
    if (startDate && endDate) {
      match.createdAt = {
        $gte: new Date(startDate),
        $lte: new Date(endDate)
      };
    }

    const [byType, bySeverity, byStatus] = await Promise.all([
      Incident.aggregate([
        { $match: match },
        { $group: { _id: '$type', count: { $sum: 1 } } },
        { $sort: { count: -1 } }
      ]),
      Incident.aggregate([
        { $match: match },
        { $group: { _id: '$severity', count: { $sum: 1 } } },
        { $sort: { count: -1 } }
      ]),
      Incident.aggregate([
        { $match: match },
        { $group: { _id: '$status', count: { $sum: 1 } } },
        { $sort: { count: -1 } }
      ])
    ]);

    res.json({
      success: true,
      data: {
        byType,
        bySeverity,
        byStatus
      }
    });
  } catch (error) {
    console.error('Incident report error:', error);
    res.status(500).json({ message: 'Failed to generate report' });
  }
});

// 🔍 SYSTEM LOGS
router.get('/logs', protect, isAdmin, async (req, res) => {
  try {
    const { page = 1, limit = 50, type } = req.query;
    
    // You can implement a logging system or fetch from a logs collection
    // For now, returning recent activities
    const activities = await Incident.find()
      .populate('userId', 'name email')
      .sort({ createdAt: -1 })
      .limit(limit * 1)
      .skip((page - 1) * limit);

    res.json({
      success: true,
      data: activities,
      message: 'System logs retrieved (showing incidents as activities)'
    });
  } catch (error) {
    console.error('Logs error:', error);
    res.status(500).json({ message: 'Failed to fetch logs' });
  }
});

module.exports = router;
