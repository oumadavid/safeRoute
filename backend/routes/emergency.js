const express = require('express');
const router = express.Router();
const EmergencyIncident = require('../models/EmergencyIncident');
const Contact = require('../models/Contact');
const smsService = require('../services/smsService');
const emailService = require('../services/emailService');
const liveShare = require('../services/liveShareService');
const sosService = require('../services/sosService');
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
      // Location is optional — never invent a pin.
    }

    const hasCoords =
      location &&
      Number.isFinite(Number(location.lat)) &&
      Number.isFinite(Number(location.lng));

    const geoLocation = hasCoords
      ? { type: 'Point', coordinates: [Number(location.lng), Number(location.lat)] }
      : undefined;

    let contactsToNotify = emergencyContacts;
    if (!contactsToNotify || contactsToNotify.length === 0) {
      const userContacts = await Contact.find({ userId: String(userId) });
      contactsToNotify = userContacts.map((contact) => contact._id);
    }

    const emergencyIncident = new EmergencyIncident({
      userId,
      ...(geoLocation ? { location: geoLocation } : {}),
      locationDescription: hasCoords ? locationDescription : (locationDescription || 'Location unavailable'),
      additionalInfo,
      emergencyContacts: contactsToNotify,
      status: 'active',
    });

    const savedIncident = await emergencyIncident.save();

    const populatedIncident = await EmergencyIncident.findById(savedIncident._id)
      .populate('emergencyContacts', 'name phone email relationship')
      .populate('userId', 'firstName lastName username email phone');

    let liveSharePayload = null;
    if (hasCoords && req.user) {
      try {
        const session = await liveShare.startSession({
          user: req.user,
          kind: 'sos',
          durationMinutes: liveShare.DEFAULT_MINUTES.sos,
          includeLocation: req.user.appSettings?.emergencyLocationSharing !== false,
          coords: { lat: Number(location.lat), lng: Number(location.lng) },
          contactIds: (populatedIncident.emergencyContacts || []).map((c) => c._id).filter(Boolean),
          incidentId: populatedIncident._id,
        });
        const emails = (populatedIncident.emergencyContacts || []).map((c) => c.email).filter(Boolean);
        await liveShare.addMatchingAppUsers(session, emails);
        liveSharePayload = liveShare.toOwner(session);
        populatedIncident._liveUrl = liveShare.liveUrl(session.token);
        populatedIncident._liveExpires = session.expiresAt;
      } catch (err) {
        console.error('SOS live share failed:', err.message);
      }
    }

    res.status(201).json({
      success: true,
      message: 'Emergency SOS recorded. Alerts are being sent.',
      incident: populatedIncident,
      contactsQueued: (populatedIncident.emergencyContacts || []).length,
      locationShared: Boolean(hasCoords && liveSharePayload),
      liveShare: liveSharePayload,
    });

    notifyEmergencyContacts(populatedIncident, req.user, liveSharePayload).catch((err) =>
      console.error('SOS notify error:', err)
    );
    // WhatsApp to linked, opted-in contacts, separately: SMS and email above never wait on it.
    sosService.alertOnWhatsApp(populatedIncident, req.user, liveSharePayload);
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

async function notifyEmergencyContacts(incident, user, liveSharePayload) {
  const result = { sms: 0, email: 0, failed: 0, liveShare: liveSharePayload || null };
  try {
    const { emergencyContacts, userId, location } = incident;
    const hasCoords = Array.isArray(location?.coordinates) && location.coordinates.length >= 2;
    const includeLocation = user?.appSettings?.emergencyLocationSharing !== false;
    let mapsUrl = '';
    let expiresLabel = '';

    if (liveSharePayload?.token) {
      mapsUrl = liveShare.liveUrl(liveSharePayload.token);
      expiresLabel = liveSharePayload.expiresAt
        ? new Date(liveSharePayload.expiresAt).toLocaleString()
        : '';
    } else if (hasCoords && includeLocation) {
      mapsUrl = `https://maps.google.com/?q=${location.coordinates[1]},${location.coordinates[0]}`;
    }

    const userName = displayName(userId);

    await Promise.allSettled(
      (emergencyContacts || []).map(async (contact) => {
        let reached = false;
        const jobs = [];
        if (contact.phone) {
          jobs.push(
            smsService.sendEmergencySMS(contact.phone, userName, mapsUrl)
              .then(() => { result.sms += 1; reached = true; })
              .catch((err) => console.error(`SOS SMS failed for ${contact.name}:`, err.message))
          );
        }
        if (contact.email) {
          jobs.push(
            emailService.sendEmergencySOSEmail(
              contact.email,
              contact.name || 'there',
              userName,
              mapsUrl,
              { live: Boolean(mapsUrl && liveSharePayload), expiresAt: expiresLabel }
            )
              .then(() => { result.email += 1; reached = true; })
              .catch((err) => console.error(`SOS email failed for ${contact.name}:`, err.message))
          );
        }
        await Promise.allSettled(jobs);
        if (!reached) result.failed += 1;
      })
    );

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
