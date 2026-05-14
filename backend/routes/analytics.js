const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');

// ✅ FIXED: Import protect middleware from auth
const { protect } = require('../middlewares/auth');

// Assuming you have these models - adjust paths as needed
const Incident = require('../models/Incident');
const User = require('../models/User');
const Notification = require('../models/Notification');

const STUDENT_VISIBLE_STATUSES = ['verified', 'approved', 'hotspot_confirmed'];

const buildVisibleIncidentMatch = (req, filters = {}) => {
  if (req.user?.role === 'admin') {
    return filters;
  }

  return {
    ...filters,
    $or: [
      { status: { $in: STUDENT_VISIBLE_STATUSES } },
      { status: 'resolved', isVerified: true }
    ]
  };
};

// 📊 GET INCIDENT TRENDS (last 30 days)
router.get('/trends', protect, async (req, res) => {
  try {
    const { days = 30 } = req.query;
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - parseInt(days));

    const trends = await Incident.aggregate([
      {
        $match: buildVisibleIncidentMatch(req, {
          createdAt: { $gte: startDate }
        })
      },
      {
        $group: {
          _id: {
            date: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } },
            type: "$type"
          },
          count: { $sum: 1 }
        }
      },
      {
        $sort: { "_id.date": 1 }
      }
    ]);

    // Format for chart consumption
    const formattedTrends = {};
    trends.forEach(item => {
      const date = item._id.date;
      if (!formattedTrends[date]) {
        formattedTrends[date] = { date, total: 0 };
      }
      formattedTrends[date][item._id.type] = item.count;
      formattedTrends[date].total += item.count;
    });

    res.json({
      success: true,
      data: Object.values(formattedTrends)
    });
  } catch (error) {
    console.error('Trends error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch trends' });
  }
});

// 🔥 GET SAFETY HOTSPOTS
router.get('/hotspots', protect, async (req, res) => {
  try {
    const { days = 30, radius = 0.01 } = req.query; // ~1km radius
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - parseInt(days));

    const hotspots = await Incident.aggregate([
      {
        $match: buildVisibleIncidentMatch(req, {
          createdAt: { $gte: startDate },
          'location.coordinates': { $exists: true }
        })
      },
      {
        $addFields: {
          roundedLat: {
            $round: [{ $arrayElemAt: ["$location.coordinates", 1] }, 2]
          },
          roundedLng: {
            $round: [{ $arrayElemAt: ["$location.coordinates", 0] }, 2]
          }
        }
      },
      {
        $group: {
          _id: {
            lat: "$roundedLat",
            lng: "$roundedLng"
          },
          count: { $sum: 1 },
          incidents: { $push: { type: "$type", severity: "$severity" } },
          avgLat: { $avg: { $arrayElemAt: ["$location.coordinates", 1] } },
          avgLng: { $avg: { $arrayElemAt: ["$location.coordinates", 0] } }
        }
      },
      {
        $match: {
          count: { $gte: 3 } // Minimum 3 incidents to be considered a hotspot
        }
      },
      {
        $project: {
          _id: 0,
          location: {
            lat: "$avgLat",
            lng: "$avgLng"
          },
          incidentCount: "$count",
          incidents: "$incidents",
          riskLevel: {
            $cond: [
              { $gte: ["$count", 10] },
              "high",
              { $cond: [{ $gte: ["$count", 5] }, "medium", "low"] }
            ]
          }
        }
      },
      {
        $sort: { incidentCount: -1 }
      }
    ]);

    res.json({
      success: true,
      data: hotspots
    });
  } catch (error) {
    console.error('Hotspots error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch hotspots' });
  }
});

// 📈 GET INCIDENT STATISTICS
router.get('/stats', protect, async (req, res) => {
  try {
    const { days = 30 } = req.query;
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - parseInt(days));

    const [stats, severityBreakdown, typeBreakdown] = await Promise.all([
      // Overall stats
      Incident.aggregate([
        {
          $match: buildVisibleIncidentMatch(req, { createdAt: { $gte: startDate } })
        },
        {
          $group: {
            _id: null,
            total: { $sum: 1 },
            resolved: {
              $sum: { $cond: [{ $eq: ["$status", "resolved"] }, 1, 0] }
            },
            active: {
              $sum: { $cond: [{ $eq: ["$status", "active"] }, 1, 0] }
            }
          }
        }
      ]),

      // Severity breakdown
      Incident.aggregate([
        {
          $match: buildVisibleIncidentMatch(req, { createdAt: { $gte: startDate } })
        },
        {
          $group: {
            _id: "$severity",
            count: { $sum: 1 }
          }
        }
      ]),

      // Type breakdown
      Incident.aggregate([
        {
          $match: buildVisibleIncidentMatch(req, { createdAt: { $gte: startDate } })
        },
        {
          $group: {
            _id: "$type",
            count: { $sum: 1 }
          }
        },
        {
          $sort: { count: -1 }
        }
      ])
    ]);

    res.json({
      success: true,
      data: {
        overview: stats[0] || { total: 0, resolved: 0, active: 0 },
        bySeverity: severityBreakdown,
        byType: typeBreakdown
      }
    });
  } catch (error) {
    console.error('Stats error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch stats' });
  }
});

// 🎯 GET PROACTIVE INSIGHTS
router.get('/insights', protect, async (req, res) => {
  try {
    const userId = req.user.id;
    const insights = [];

    // Get user's common routes or recent locations
    const userIncidents = await Incident.find(buildVisibleIncidentMatch(req, {
      createdAt: { $gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) }
    })).sort({ createdAt: -1 });

    // Insight 1: Peak danger times
    const hourlyData = await Incident.aggregate([
      {
        $match: buildVisibleIncidentMatch(req, {
          createdAt: { $gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) }
        })
      },
      {
        $group: {
          _id: { $hour: "$createdAt" },
          count: { $sum: 1 }
        }
      },
      {
        $sort: { count: -1 }
      },
      {
        $limit: 3
      }
    ]);

    if (hourlyData.length > 0) {
      const peakHour = hourlyData[0]._id;
      insights.push({
        type: 'peak_time',
        title: 'Peak Danger Hours',
        message: `Most incidents occur around ${peakHour}:00. Consider alternative routes during this time.`,
        severity: 'medium',
        actionable: true
      });
    }

    // Insight 2: Trending incident types
    const trendingTypes = await Incident.aggregate([
      {
        $match: buildVisibleIncidentMatch(req, {
          createdAt: { $gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) }
        })
      },
      {
        $group: {
          _id: "$type",
          count: { $sum: 1 }
        }
      },
      {
        $sort: { count: -1 }
      },
      {
        $limit: 1
      }
    ]);

    if (trendingTypes.length > 0) {
      insights.push({
        type: 'trending_incident',
        title: `Rising ${trendingTypes[0]._id} Reports`,
        message: `${trendingTypes[0].count} ${trendingTypes[0]._id} incidents reported this week. Stay vigilant.`,
        severity: 'high',
        actionable: true
      });
    }

    // Insight 3: Safe zones
    const safestHours = await Incident.aggregate([
      {
        $match: buildVisibleIncidentMatch(req, {
          createdAt: { $gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) }
        })
      },
      {
        $group: {
          _id: { $hour: "$createdAt" },
          count: { $sum: 1 }
        }
      },
      {
        $sort: { count: 1 }
      },
      {
        $limit: 1
      }
    ]);

    if (safestHours.length > 0) {
      const safeHour = safestHours[0]._id;
      insights.push({
        type: 'safe_time',
        title: 'Safest Travel Times',
        message: `${safeHour}:00 has the lowest incident rate. Consider traveling during this time.`,
        severity: 'low',
        actionable: true
      });
    }

    res.json({
      success: true,
      data: insights
    });
  } catch (error) {
    console.error('Insights error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch insights' });
  }
});

// 🔔 CREATE PROACTIVE NOTIFICATION
router.post('/proactive-alert', protect, async (req, res) => {
  try {
    const { location, radius = 1 } = req.body; // radius in km
    
    if (!location || !location.lat || !location.lng) {
      return res.status(400).json({
        success: false,
        message: 'Location is required'
      });
    }

    // Find recent incidents near the location
    const recentIncidents = await Incident.find(buildVisibleIncidentMatch(req, {
      createdAt: { $gte: new Date(Date.now() - 24 * 60 * 60 * 1000) }, // Last 24 hours
      location: {
        $near: {
          $geometry: {
            type: 'Point',
            coordinates: [location.lng, location.lat]
          },
          $maxDistance: radius * 1000 // Convert to meters
        }
      }
    }));

    if (recentIncidents.length >= 2) {
      // Create notification for user
      const notification = new Notification({
        userId: req.user.id,
        type: 'proactive_alert',
        title: '⚠️ Safety Alert',
        message: `${recentIncidents.length} incidents reported near your location in the last 24 hours. Consider an alternative route.`,
        relatedId: recentIncidents[0]._id,
        isRead: false
      });

      await notification.save();

      // Emit real-time notification
      if (req.io) {
        req.io.to(`user-${req.user.id}`).emit('new-notification', notification);
      }

      return res.json({
        success: true,
        alert: true,
        incidentCount: recentIncidents.length,
        notification
      });
    }

    res.json({
      success: true,
      alert: false,
      message: 'Area is currently safe'
    });
  } catch (error) {
    console.error('Proactive alert error:', error);
    res.status(500).json({ success: false, message: 'Failed to create alert' });
  }
});

module.exports = router;
