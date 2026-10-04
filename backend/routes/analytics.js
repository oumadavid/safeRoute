const express = require('express');
const router = express.Router();

const { protect } = require('../middlewares/auth');
const Incident = require('../models/Incident');
const notificationService = require('../services/notificationService');
const cache = require('../services/memoryCache');

const ANALYTICS_TTL_MS = 60_000;

const clampDays = (days) => Math.min(Math.max(parseInt(days, 10) || 30, 1), 90);

// 📊 GET INCIDENT TRENDS (last 30 days)
router.get('/trends', protect, async (req, res) => {
  try {
    const days = clampDays(req.query.days);
    const cacheKey = `analytics:trends:${days}`;
    const cached = cache.get(cacheKey);
    if (cached) return res.json({ success: true, data: cached });

    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);

    const trends = await Incident.aggregate([
      {
        $match: {
          createdAt: { $gte: startDate }
        }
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

    const data = Object.values(formattedTrends);
    cache.set(cacheKey, data, ANALYTICS_TTL_MS);
    res.json({
      success: true,
      data
    });
  } catch (error) {
    console.error('Trends error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch trends' });
  }
});

// 🔥 GET SAFETY HOTSPOTS
router.get('/hotspots', protect, async (req, res) => {
  try {
    const days = clampDays(req.query.days);
    const radius = req.query.radius || 0.01;
    const cacheKey = `analytics:hotspots:${days}:${radius}`;
    const cached = cache.get(cacheKey);
    if (cached) return res.json({ success: true, data: cached });

    const startDate = new Date();
    startDate.setDate(startDate.getDate() - clampDays(days));

    const hotspots = await Incident.aggregate([
      {
        $match: {
          createdAt: { $gte: startDate },
          'location.coordinates': { $exists: true }
        }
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
          incidents: { $slice: ["$incidents", 10] },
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

    cache.set(cacheKey, hotspots, ANALYTICS_TTL_MS);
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
    const days = clampDays(req.query.days);
    const cacheKey = `analytics:stats:${days}`;
    const cached = cache.get(cacheKey);
    if (cached) return res.json({ success: true, data: cached });

    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);

    const [stats, severityBreakdown, typeBreakdown] = await Promise.all([
      // Overall stats
      Incident.aggregate([
        {
          $match: { createdAt: { $gte: startDate } }
        },
        {
          $group: {
            _id: null,
            total: { $sum: 1 },
            highSeverity: {
              $sum: { $cond: [{ $in: ["$severity", ["high", "critical"]] }, 1, 0] }
            },
            last24h: {
              $sum: { $cond: [{ $gte: ["$createdAt", new Date(Date.now() - 24 * 60 * 60 * 1000)] }, 1, 0] }
            }
          }
        }
      ]),

      // Severity breakdown
      Incident.aggregate([
        {
          $match: { createdAt: { $gte: startDate } }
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
          $match: { createdAt: { $gte: startDate } }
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

    const data = {
      overview: stats[0] || { total: 0, highSeverity: 0, last24h: 0 },
      bySeverity: severityBreakdown,
      byType: typeBreakdown
    };
    cache.set(cacheKey, data, ANALYTICS_TTL_MS);
    res.json({
      success: true,
      data
    });
  } catch (error) {
    console.error('Stats error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch stats' });
  }
});

// 🎯 GET PROACTIVE INSIGHTS
router.get('/insights', protect, async (req, res) => {
  try {
    const insights = [];
    const days = clampDays(req.query.days);
    const cacheKey = `analytics:insights:${days}`;
    const cached = cache.get(cacheKey);
    if (cached) return res.json({ success: true, data: cached });

    const since = new Date();
    since.setDate(since.getDate() - days);
    const MIN_COUNT = 3;

    // Insight 1: Peak danger times
    const hourlyData = await Incident.aggregate([
      {
        $match: {
          createdAt: { $gte: since }
        }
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

    if (hourlyData.length > 0 && hourlyData[0].count >= MIN_COUNT) {
      const peakHour = hourlyData[0]._id;
      insights.push({
        type: 'peak_time',
        title: 'Peak incident hours',
        message: `Most reports in this period were around ${peakHour}:00 (${hourlyData[0].count} incidents).`,
        severity: 'medium',
        actionable: true
      });
    }

    // Insight 2: Trending incident types
    const trendingTypes = await Incident.aggregate([
      {
        $match: {
          createdAt: { $gte: since }
        }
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

    if (trendingTypes.length > 0 && trendingTypes[0].count >= MIN_COUNT) {
      const label = String(trendingTypes[0]._id || 'incident').replace(/_/g, ' ');
      insights.push({
        type: 'trending_incident',
        title: `Most reported: ${label}`,
        message: `${trendingTypes[0].count} ${label} reports in the selected period.`,
        severity: 'high',
        actionable: true
      });
    }

    // Insight 3: Safe zones
    const safestHours = await Incident.aggregate([
      {
        $match: {
          createdAt: { $gte: since }
        }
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

    if (safestHours.length > 0 && safestHours[0].count < (hourlyData[0]?.count || 0)) {
      const safeHour = safestHours[0]._id;
      insights.push({
        type: 'safe_time',
        title: 'Quietest hour',
        message: `${safeHour}:00 had the fewest reports in this period.`,
        severity: 'low',
        actionable: true
      });
    }

    cache.set(cacheKey, insights, ANALYTICS_TTL_MS);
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
    const recentIncidents = await Incident.find({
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
    });

    if (recentIncidents.length >= 2) {
      const result = await notificationService.notifyUser({
        userId: req.user.id,
        type: 'incident_nearby',
        title: 'Incidents on this route',
        message: `${recentIncidents.length} incidents reported near this destination in the last 24 hours. Consider an alternative route.`,
        relatedId: recentIncidents[0]._id,
        actionUrl: '/dashboard',
        pushTag: `route-alert-${req.user.id}`,
      });

      return res.json({
        success: true,
        alert: true,
        incidentCount: recentIncidents.length,
        notification: result.notification || null,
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