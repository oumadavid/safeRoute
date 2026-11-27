const express = require('express');
const router = express.Router();
const { protect } = require('../middlewares/auth');
const User = require('../models/User');
const Incident = require('../models/Incident');
const notificationService = require('../services/notificationService');
const sosService = require('../services/sosService');
const EmergencyIncident = require('../models/EmergencyIncident');
const Checkin = require('../models/Checkin');
const WelfareCheck = require('../models/WelfareCheck');
const incidentMedia = require('../services/incidentMedia');

// Admin authorization middleware
const isAdmin = async (req, res, next) => {
  try {
    if (!req.user) {
      return res.status(401).json({ message: 'Not authenticated' });
    }

    if (req.user.role !== 'admin') {
      return res.status(403).json({ 
        message: 'Access denied. Admin privileges required.',
        userRole: req.user.role || 'none'
      });
    }

    next();
  } catch (error) {
    console.error('Admin middleware error:', error);
    res.status(500).json({ message: 'Authorization error' });
  }
};

// 🆘 SOS & MISSED CHECK-INS — open SOS and the last 7 days, with what contacts replied.
router.get('/emergencies', protect, isAdmin, async (req, res) => {
  try {
    const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const [incidents, checkins, welfareChecks] = await Promise.all([
      EmergencyIncident.find({ $or: [{ status: 'active' }, { triggeredAt: { $gte: since } }] })
        .populate('userId', 'firstName lastName phone email')
        .sort({ status: 1, triggeredAt: -1 })
        .limit(50)
        .lean(),
      Checkin.find({ expiredAt: { $gte: since } }).sort({ expiredAt: -1 }).limit(50).lean(),
      // Welfare checks the student did not answer in time (Sprint 5), answered late or still unanswered.
      WelfareCheck.find({ escalatedAt: { $gte: since } }).sort({ escalatedAt: -1 }).limit(50).lean(),
    ]);
    const studentIds = [...checkins.map((c) => c.userId), ...welfareChecks.map((w) => w.userId)];
    const students = await User.find({ _id: { $in: studentIds } }).select('firstName lastName phone').lean();
    const studentById = new Map(students.map((s) => [String(s._id), s]));
    const nameOf = (u) => (u ? `${u.firstName || ''} ${u.lastName || ''}`.trim() : 'Unknown');
    const contactReplies = (list) => (list || []).filter((r) => r.response);

    res.json({
      success: true,
      sos: incidents.map((i) => {
        const replies = contactReplies(i.respondedBy);
        return {
          _id: i._id,
          status: i.status,
          triggeredAt: i.triggeredAt,
          resolvedAt: i.resolvedAt || null,
          resolvedBy: i.resolvedBy || null,
          student: { name: nameOf(i.userId), phone: i.userId && i.userId.phone ? i.userId.phone : null },
          locationDescription: i.locationDescription || null,
          contactReachedAt: i.contactReachedAt || null,
          contactReachedByName: i.contactReachedByName || null,
          latestReply: replies.length ? replies[replies.length - 1] : null,
          replies,
        };
      }),
      missedCheckins: checkins.map((c) => ({
        _id: c._id,
        status: c.status,
        endReason: c.endReason || null,
        expiredAt: c.expiredAt,
        place: c.destination || c.locationString,
        student: { name: nameOf(studentById.get(String(c.userId))), phone: (studentById.get(String(c.userId)) || {}).phone || null },
        handledAt: c.handledAt || null,
        handledByName: c.handledByName || null,
        latestReply: c.latestResponse && c.latestResponse.response ? c.latestResponse : null,
      })),
      welfareChecks: welfareChecks.map((w) => {
        const student = studentById.get(String(w.userId));
        const replies = contactReplies(w.respondedBy);
        return {
          _id: w._id,
          status: w.status,
          requesterName: w.requesterName || null,
          createdAt: w.createdAt,
          escalatedAt: w.escalatedAt,
          answer: w.answer || null,
          answeredAt: w.answeredAt || null,
          student: { name: nameOf(student), phone: (student || {}).phone || null },
          contactReachedByName: w.contactReachedByName || null,
          latestReply: replies.length ? replies[replies.length - 1] : null,
        };
      }),
    });
  } catch (error) {
    console.error('Admin emergencies error:', error);
    res.status(500).json({ message: 'Could not load SOS and missed check-ins.' });
  }
});

// 🆘 CLOSE AN SOS — an admin can close an SOS that the student has not closed themselves.
router.post('/emergencies/:id/close', protect, isAdmin, async (req, res) => {
  try {
    const resolved = await sosService.resolveSos({ incidentId: req.params.id, by: 'admin', adminId: req.user._id });
    if (!resolved) return res.status(409).json({ message: 'That SOS is not open.' });
    res.json({ success: true, incident: resolved });
  } catch (error) {
    console.error('Admin close SOS error:', error);
    res.status(500).json({ message: 'Could not close the SOS.' });
  }
});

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
      Incident.countDocuments({ status: 'active' }),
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
    if (status) query.status = status;

    // Same reporter details for app and WhatsApp reports (populate below); WhatsApp reports add their
    // media (by unguessable id, served by /api/media to admins) and the machine-generated transcript.
    const incidents = await Incident.find(query)
      .select('+media +transcript')
      .populate('userId', 'name email')
      .sort({ createdAt: -1 })
      .limit(limit * 1)
      .skip((page - 1) * limit)
      .lean();

    const total = await Incident.countDocuments(query);

    const data = incidents.map(({ media, ...incident }) => ({
      ...incident,
      media: (media || []).filter((m) => m.status !== 'processing').map((m) => ({
        kind: m.kind,
        status: m.status,
        url: m.status === 'stored' && m.publicId ? `api/media/${m.publicId}` : null,
        contentType: m.contentType,
        size: m.size,
        durationSec: m.durationSec,
        transcriptStatus: m.transcriptStatus,
        deletedAt: m.deletedAt,
        deletedReason: m.deletedReason,
      })),
    }));

    res.json({
      success: true,
      data,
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

// 📝 UPDATE INCIDENT STATUS
router.put('/incidents/:id', protect, isAdmin, async (req, res) => {
  try {
    const { status, notes, isVerified } = req.body;
    
    const incident = await Incident.findById(req.params.id);
    
    if (!incident) {
      return res.status(404).json({ message: 'Incident not found' });
    }

    // Verifying is the admin's call (the reporter cannot). A WhatsApp report's photos become public
    // only while it is verified.
    if (typeof isVerified === 'boolean') {
      incident.isVerified = isVerified;
      incident.updatedAt = new Date();
    }

    if (status) incident.status = status;
    if (notes) incident.adminNotes = notes;
    incident.updatedBy = req.user.id;

    await incident.save();
    if (typeof isVerified === 'boolean') await incidentMedia.syncPublicImages(incident._id);

    // Notify user if incident is resolved
    if (status === 'resolved' && incident.userId) {
      await notificationService.notifyUser({
        userId: incident.userId,
        type: 'incident_resolved',
        title: 'Incident resolved',
        message: `Your ${String(incident.type || 'incident').replace(/_/g, ' ')} report has been marked resolved.`,
        relatedId: incident._id,
        actionUrl: '/dashboard',
        pushTag: `incident-resolved-${incident._id}`,
      });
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
    const incident = await Incident.findByIdAndDelete(req.params.id).select('+media');
    
    if (!incident) {
      return res.status(404).json({ message: 'Incident not found' });
    }
    await incidentMedia.removeAllFor(incident);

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
    const users = await User.find(query).select('_id isActive notificationSettings').lean();

    const allowedTypes = new Set([
      'incident_alert',
      'incident_nearby',
      'incident_resolved',
      'live_share',
      'checkin_expired',
      'checkin_reminder',
      'premium_offer',
      'system',
      'other',
    ]);
    const safeType = allowedTypes.has(type) ? type : 'system';
    const pushTag = `broadcast-${Date.now()}`;

    await Promise.allSettled(
      users.map((user) =>
        notificationService.notifyUser({
          userId: user._id,
          type: safeType,
          title,
          message,
          pushTag,
          force: true,
          prefsUser: user,
        })
      )
    );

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