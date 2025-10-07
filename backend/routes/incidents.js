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
const upload = require('../middlewares/upload');

const router = express.Router();

router.use(protect);

router.post('/', upload.array('images', 5), reportIncident);
router.get('/', getIncidents);
router.get('/my', getUserIncidents);
router.get('/nearby', optionalAuth, getNearbyIncidents);
router.put('/:id', updateIncident);
router.delete('/:id', deleteIncident);

module.exports = router;