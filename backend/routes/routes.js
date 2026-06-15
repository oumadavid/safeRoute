const express = require('express');
const { protect, optionalAuth } = require('../middlewares/auth');
const { validateRoute } = require('../middlewares/validation');
const {
  calculateRoutes,
  createRoute,
  getUserRoutes,
  getRoute,
  updateRoute,
  deleteRoute,
  deleteAllUserRoutes,
  getNearbyRoutes
} = require('../controllers/routeController');

const router = express.Router();

router.use(protect);

router.post('/calculate', calculateRoutes);
router.post('/', validateRoute, createRoute);
router.get('/', getUserRoutes);
router.delete('/all', deleteAllUserRoutes);
router.get('/nearby', optionalAuth, getNearbyRoutes);
router.get('/:id', getRoute);
router.put('/:id', updateRoute);
router.delete('/:id', deleteRoute);

module.exports = router;