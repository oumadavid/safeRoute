const Route = require('../models/Route');

const createRoute = async (req, res) => {
  try {
    const { name, startLocation, endLocation, waypoints, distance, estimatedTime, isPublic } = req.body;
    
    const route = await Route.create({
      userId: req.user._id,
      name,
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
      distance,
      estimatedTime,
      isPublic
    });

    res.status(201).json(route);
  } catch (error) {
    console.error('Create route error:', error);
    res.status(500).json({ message: 'Server error creating route' });
  }
};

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

const getNearbyRoutes = async (req, res) => {
  try {
    const { lat, lng, maxDistance = 5000 } = req.query; // maxDistance in meters
    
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

module.exports = {
  createRoute,
  getUserRoutes,
  getRoute,
  updateRoute,
  deleteRoute,
  getNearbyRoutes
};