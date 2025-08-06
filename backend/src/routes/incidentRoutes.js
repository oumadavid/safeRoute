const express = require('express');
const router = express.Router();
const IncidentController = require('../controllers/incidentController');

const incidentController = new IncidentController();

router.post('/', incidentController.createIncident);
router.get('/', incidentController.getAllIncidents);
router.get('/:id', incidentController.getIncidentById);
router.put('/:id', incidentController.updateIncident);
router.delete('/:id', incidentController.deleteIncident);

module.exports = router;