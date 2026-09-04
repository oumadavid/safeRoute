const express = require('express');
const router = express.Router();
const EmergencyIncident = require('../models/EmergencyIncident');
const Contact = require('../models/Contact');
const smsService = require('../services/smsService');
const emailService = require('../services/emailService');
const liveShare = require('../services/liveShareService');
const { protect } = require('../middlewares/auth');

router.use(protect);

const ownerId = (req) => req.user._id || req.user.id;

const displayName = (user) => {
  const full = `${user.firstName || ''} ${user.lastName || ''}`.trim();
  return full || user.username || user.email || 'A SafeRoute user';
};

router.post('/sos', async (req, res) => {
  try {
    const { location, locationDescription, additionalInfo, emergencyContacts } = req.body;
    const userId = ownerId(req);

    if (!location || location.lat == null || location.lng == null) {
      return res.status(400).json({
        success: false,
        message: 'Location must contain lat and lng properties',
      });
    }

    const geoLocation = {
      type: 'Point',
      coordinates: [location.lng, location.lat],
    };

    let contactsToNotify = emergencyContacts;
    if (!contactsToNotify || contactsToNotify.length === 0) {
      const userContacts = await Contact.find({ userId: String(userId) });
      contactsToNotify = userContacts.map((contact) => contact._id);
    }

    const emergencyIncident = new EmergencyIncident({
      userId,
      location: geoLocation,
      locationDescription,
      additionalInfo,
      emergencyContacts: contactsToNotify,
      status: 'active',
    });

    const savedIncident = await emergencyIncident.save();

    const populatedIncident = await EmergencyIncident.findById(savedIncident._id)
      .populate('emergencyContacts', 'name phone email relationship')
      .populate('userId', 'firstName lastName username email phone');

    const notifyResult = await notifyEmergencyContacts(populatedIncident, req.user);

    res.status(201).json({
      success: true,
      message: 'Emergency SOS activated successfully',
      incident: populatedIncident,
      contactsNotified: notifyResult.sms + notifyResult.email,
      smsSent: notifyResult.sms,
      emailsSent: notifyResult.email,
      failed: notifyResult.failed,
      liveShare: notifyResult.liveShare || null,
    });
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
    const activeIncidents = await EmergencyIncident.find({ status: 'active' })
      .populate('userId', 'firstName lastName username email phone')
      .populate('emergencyContacts', 'name phone email')
      .sort({ triggeredAt: -1 });

    res.json({ success: true, data: activeIncidents });
  } catch (error) {
    console.error('Get active emergencies error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

async function notifyEmergencyContacts(incident, user) {
  const result = { sms: 0, email: 0, failed: 0, liveShare: null };
  try {
    const { emergencyContacts, userId, location } = incident;
    const [lng, lat] = location.coordinates;
    const includeLocation = user?.appSettings?.emergencyLocationSharing !== false;
    let mapsUrl = includeLocation ? `https://maps.google.com/?q=${lat},${lng}` : '';
    let expiresLabel = '';

    if (includeLocation && user) {
      try {
        const session = await liveShare.startSession({
          user,
          kind: 'sos',
          durationMinutes: liveShare.DEFAULT_MINUTES.sos,
          includeLocation: true,
          coords: { lat, lng },
          contactIds: (emergencyContacts || []).map((c) => c._id).filter(Boolean),
          incidentId: incident._id,
        });
        const emails = (emergencyContacts || []).map((c) => c.email).filter(Boolean);
        await liveShare.addMatchingAppUsers(session, emails);
        mapsUrl = liveShare.liveUrl(session.token);
        expiresLabel = session.expiresAt.toLocaleString();
        result.liveShare = liveShare.toOwner(session);
      } catch (err) {
        console.error('SOS live share failed:', err.message);
      }
    }

    const userName = displayName(userId);

    for (const contact of emergencyContacts || []) {
      let reached = false;
      if (contact.phone) {
        try {
          await smsService.sendEmergencySMS(contact.phone, userName, mapsUrl);
          result.sms += 1;
          reached = true;
        } catch (err) {
          console.error(`SOS SMS failed for ${contact.name}:`, err.message);
        }
      }
      if (contact.email) {
        try {
          await emailService.sendEmergencySOSEmail(
            contact.email,
            contact.name || 'there',
            userName,
            mapsUrl,
            { live: Boolean(result.liveShare), expiresAt: expiresLabel }
          );
          result.email += 1;
          reached = true;
        } catch (err) {
          console.error(`SOS email failed for ${contact.name}:`, err.message);
        }
      }
      if (!reached) result.failed += 1;
    }

    await EmergencyIncident.findByIdAndUpdate(incident._id, {
      'notificationsSent.sms': result.sms > 0,
      'notificationsSent.email': result.email > 0,
    });

    return result;
  } catch (error) {
    console.error('Error in emergency notification system:', error);
    return result;
  }
}

module.exports = router;
