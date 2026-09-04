const Route = require('../models/Route');
const SafetyService = require('../services/safetyService');
const RouteCalculationService = require('../services/routeCalculationService');

// Calculate routes with OSRM and safety scoring
const calculateRoutes = async (req, res) => {
  try {
    const { startCoords, endCoords, preferences } = req.body;

    // Validate input
    if (!startCoords || !endCoords) {
      return res.status(400).json({ 
        success: false,
        message: 'Start and end coordinates are required' 
      });
    }

    if (
      !Number.isFinite(Number(startCoords.lat)) ||
      !Number.isFinite(Number(startCoords.lng)) ||
      !Number.isFinite(Number(endCoords.lat)) ||
      !Number.isFinite(Number(endCoords.lng))
    ) {
      return res.status(400).json({ 
        success: false,
        message: 'Invalid coordinate format. Required: {lat, lng}' 
      });
    }

    console.log('📍 Calculating routes:', {
      from: `${startCoords.lat}, ${startCoords.lng}`,
      to: `${endCoords.lat}, ${endCoords.lng}`,
      preferences: preferences
    });

    // Calculate routes using OSRM + safety scoring
    const routes = await RouteCalculationService.calculateRoutesWithSafety(
      startCoords,
      endCoords,
      preferences || {}
    );

    if (!routes || routes.length === 0) {
      return res.status(500).json({
        success: false,
        message: 'Unable to calculate routes. Please try again.'
      });
    }

    console.log('✅ Routes calculated successfully:', routes.length, 'routes');

    // Return routes to frontend
    res.json({
      success: true,
      routes: routes
    });

  } catch (error) {
    console.error('❌ Calculate routes error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error calculating routes',
      error: error.message
    });
  }
};

// Create/save a route
const createRoute = async (req, res) => {
  try {
    const { name, destinationName, startLocation, endLocation, waypoints, distance, estimatedTime, isPublic, safetyScore, coordinates } = req.body;

    if (!startLocation || !endLocation || !distance || !estimatedTime) {
      return res.status(400).json({ message: 'Missing required route data' });
    }

    let lineCoordinates = Array.isArray(coordinates) && coordinates.length >= 2
      ? coordinates.map((coord) => [Number(coord[0]), Number(coord[1])]).filter((coord) => coord.length >= 2 && Number.isFinite(coord[0]) && Number.isFinite(coord[1]))
      : [];

    if (lineCoordinates.length < 2) {
      lineCoordinates = [
        [startLocation.lng, startLocation.lat],
        ...(waypoints ? waypoints.map((wp) => [wp.lng, wp.lat]) : []),
        [endLocation.lng, endLocation.lat],
      ];
    }

    const routeGeometry = {
      type: 'LineString',
      coordinates: lineCoordinates,
    };

    const resolvedScore = Number.isFinite(Number(safetyScore))
      ? Number(safetyScore)
      : (await SafetyService.calculateRouteSafety(routeGeometry)).safetyScore;

    const route = await Route.create({
      userId: req.user._id,
      name,
      destinationName: destinationName || '',
      startLocation: {
        type: 'Point',
        coordinates: [startLocation.lng, startLocation.lat]
      },
      endLocation: {
        type: 'Point',
        coordinates: [endLocation.lng, endLocation.lat]
      },
      waypoints: waypoints ? waypoints.map(wp => ({
        type: 'Point',
        coordinates: [wp.lng, wp.lat]
      })) : [],
      geometry: routeGeometry,
      distance,
      estimatedTime,
      safetyScore: resolvedScore,
      isPublic
    });

    res.status(201).json({
      route,
    });

  } catch (error) {
    console.error('Create route error:', error);
    res.status(500).json({ message: 'Server error creating route' });
  }
};

// Get user routes
const getUserRoutes = async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const skip = (page - 1) * limit;

    const routes = await Route.find({ userId: req.user._id })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit);

    const total = await Route.countDocuments({ userId: req.user._id });

    res.json({
      routes,
      currentPage: page,
      totalPages: Math.ceil(total / limit),
      totalRoutes: total
    });
  } catch (error) {
    console.error('Get user routes error:', error);
    res.status(500).json({ message: 'Server error fetching routes' });
  }
};

// Get single route
const getRoute = async (req, res) => {
  try {
    const route = await Route.findOne({
      _id: req.params.id,
      userId: req.user._id
    });

    if (!route) {
      return res.status(404).json({ message: 'Route not found' });
    }

    res.json(route);
  } catch (error) {
    console.error('Get route error:', error);
    res.status(500).json({ message: 'Server error fetching route' });
  }
};

// Update route
const updateRoute = async (req, res) => {
  try {
    const { name, isPublic, safetyScore } = req.body;

    const route = await Route.findOneAndUpdate(
      { _id: req.params.id, userId: req.user._id },
      { name, isPublic, safetyScore, updatedAt: Date.now() },
      { new: true, runValidators: true }
    );

    if (!route) {
      return res.status(404).json({ message: 'Route not found' });
    }

    res.json(route);
  } catch (error) {
    console.error('Update route error:', error);
    res.status(500).json({ message: 'Server error updating route' });
  }
};

// Delete route
const deleteRoute = async (req, res) => {
  try {
    const route = await Route.findOneAndDelete({
      _id: req.params.id,
      userId: req.user._id
    });

    if (!route) {
      return res.status(404).json({ message: 'Route not found' });
    }

    res.json({ message: 'Route deleted successfully' });
  } catch (error) {
    console.error('Delete route error:', error);
    res.status(500).json({ message: 'Server error deleting route' });
  }
};

// Get nearby public routes
const getNearbyRoutes = async (req, res) => {
  try {
    const { lat, lng, maxDistance = 5000 } = req.query;

    if (!lat || !lng) {
      return res.status(400).json({ message: 'Latitude and longitude are required' });
    }

    const routes = await Route.find({
      isPublic: true,
      startLocation: {
        $near: {
          $geometry: {
            type: "Point",
            coordinates: [parseFloat(lng), parseFloat(lat)]
          },
          $maxDistance: parseInt(maxDistance)
        }
      }
    }).populate('userId', 'username firstName lastName');

    res.json(routes);
  } catch (error) {
    console.error('Get nearby routes error:', error);
    res.status(500).json({ message: 'Server error fetching nearby routes' });
  }
};

// Delete all routes for user (clear history)
const deleteAllUserRoutes = async (req, res) => {
  try {
    await Route.deleteMany({ userId: req.user._id });
    res.json({ message: 'Route history cleared' });
  } catch (error) {
    console.error('Delete all routes error:', error);
    res.status(500).json({ message: 'Server error clearing history' });
  }
};

module.exports = {
  calculateRoutes,
  createRoute,
  getUserRoutes,
  getRoute,
  updateRoute,
  deleteRoute,
  deleteAllUserRoutes,
  getNearbyRoutes
};
