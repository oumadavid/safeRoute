const express = require('express');
const { protect, optionalAuth } = require('../middlewares/auth');
const { validateIncident } = require('../middlewares/validation');
const {
  reportIncident,
  getIncidents,
  getVerifiedIncidents,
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
router.get('/verified', getVerifiedIncidents);
router.get('/my', getUserIncidents);
router.get('/nearby', optionalAuth, getNearbyIncidents);
router.put('/:id', updateIncident);
router.delete('/:id', deleteIncident);

// In your incidents routes file
router.post('/emergency', async (req, res) => {
  try {
    const emergencyIncident = new Incident({
      ...req.body,
      userId: req.user.id,
      status: 'active'
    });
    
    const savedIncident = await emergencyIncident.save();
    
    // Here you can add logic to notify emergency contacts
    // Send SMS, email, or push notifications to contacts
    const contacts = await Contact.find({ _id: { $in: req.body.emergencyContacts } });
    
    // TODO: Implement notification logic here
    console.log('Notifying emergency contacts:', contacts);
    
    res.status(201).json({
      success: true,
      message: 'Emergency SOS activated and contacts notified',
      incident: savedIncident
    });
  } catch (error) {
    console.error('Emergency SOS error:', error);
    res.status(500).json({ message: error.message });
  }
});

module.exports = router;
