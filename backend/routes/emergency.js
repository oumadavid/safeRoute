const express = require('express');
const router = express.Router();
const EmergencyIncident = require('../models/EmergencyIncident');
const sosService = require('../services/sosService');
const { protect } = require('../middlewares/auth');

router.use(protect);

const ownerId = (req) => req.user._id || req.user.id;

router.post('/sos', async (req, res) => {
  try {
    const { location, locationDescription, additionalInfo, emergencyContacts } = req.body;
    // Location is optional: never invent a pin.
    const { incident, liveSharePayload, locationShared, startAlerts } = await sosService.triggerSos({
      user: req.user,
      location,
      locationDescription,
      additionalInfo,
      contactIds: emergencyContacts,
    });

    res.status(201).json({
      success: true,
      message: 'Emergency SOS recorded. Alerts are being sent.',
      incident,
      contactsQueued: (incident.emergencyContacts || []).length,
      locationShared,
      liveShare: liveSharePayload,
    });

    // SMS and email, then WhatsApp separately: neither waits on WhatsApp.
    startAlerts();
  } catch (error) {
    console.error('Emergency SOS error:', error);
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
});

router.get('/incidents', async (req, res) => {
  try {
    const incidents = await EmergencyIncident.find({ userId: ownerId(req) })
      .populate('emergencyContacts', 'name phone email relationship')
      .sort({ triggeredAt: -1 });

    res.json({ success: true, data: incidents });
  } catch (error) {
    console.error('Get emergency incidents error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

router.patch('/incidents/:id/status', async (req, res) => {
  try {
    const { status } = req.body;
    const incident = await EmergencyIncident.findOne({
      _id: req.params.id,
      userId: ownerId(req),
    });

    if (!incident) {
      return res.status(404).json({ success: false, message: 'Emergency incident not found' });
    }

    // The student confirming they are safe: close it once and tell the contacts who got the SOS.
    if (status === 'resolved') {
      const resolved = await sosService.resolveSos({ incidentId: incident._id, userId: ownerId(req), by: 'student' });
      const current = resolved || await EmergencyIncident.findById(incident._id).lean();
      return res.json({ success: true, message: 'Emergency incident resolved', incident: current });
    }

    incident.status = status;
    if (status === 'resolved') incident.resolvedAt = new Date();
    await incident.save();

    res.json({ success: true, message: `Emergency incident ${status}`, incident });
  } catch (error) {
    console.error('Update emergency status error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

router.get('/active', async (req, res) => {
  try {
    const activeIncidents = await EmergencyIncident.find({
      status: 'active',
      userId: ownerId(req),
    })
      .populate('userId', 'firstName lastName username email phone')
      .populate('emergencyContacts', 'name phone email')
      .sort({ triggeredAt: -1 });

    res.json({ success: true, data: activeIncidents });
  } catch (error) {
    console.error('Get active emergencies error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

module.exports = router;
