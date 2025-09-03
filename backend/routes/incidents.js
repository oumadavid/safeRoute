const express = require('express');
const { protect, optionalAuth } = require('../middlewares/auth');
const { validateIncident } = require('../middlewares/validation');
const {
  reportIncident,
  getIncidents,
  getUserIncidents,
  getNearbyIncidents,
  updateIncident,
  deleteIncident
} = require('../controllers/incidentController');

const router = express.Router();

router.use(protect);

router.post('/', validateIncident, reportIncident);
router.get('/', getIncidents);
router.get('/my', getUserIncidents);
router.get('/nearby', optionalAuth, getNearbyIncidents);
router.put('/:id', updateIncident);
router.delete('/:id', deleteIncident);

module.exports = router;