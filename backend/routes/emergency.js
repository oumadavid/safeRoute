const express = require('express');
const router = express.Router();
const EmergencyIncident = require('../models/EmergencyIncident');
const Contact = require('../models/Contact');
const User = require('../models/User');
const smsService = require('../services/smsService'); // hypothetical SMS service module
const { protect } = require('../middlewares/auth');

router.use(protect);

// Trigger emergency SOS
router.post('/sos', async (req, res) => {
  try {
    const { location, locationDescription, additionalInfo, emergencyContacts } = req.body;
    const userId = req.user.id;

    // Validate location
    if (!location || !location.lat || !location.lng) {
      return res.status(400).json({
        success: false,
        message: 'Location must contain lat and lng properties'
      });
    }

    // Convert to GeoJSON format
    const geoLocation = {
      type: 'Point',
      coordinates: [location.lng, location.lat] // [longitude, latitude]
    };

    // Get user's emergency contacts if not provided
    let contactsToNotify = emergencyContacts;
    if (!contactsToNotify || contactsToNotify.length === 0) {
      const userContacts = await Contact.find({ userId });
      contactsToNotify = userContacts.map(contact => contact._id);
    }

    // Create emergency incident
    const emergencyIncident = new EmergencyIncident({
      userId,
      location: geoLocation,
      locationDescription,
      additionalInfo,
      emergencyContacts: contactsToNotify,
      status: 'active'
    });

    const savedIncident = await emergencyIncident.save();

    // Populate incident with contact details for notification
    const populatedIncident = await EmergencyIncident.findById(savedIncident._id)
      .populate('emergencyContacts', 'name phone email relationship')
      .populate('userId', 'name phone email');

    // Notify emergency contacts
    await notifyEmergencyContacts(populatedIncident);

    res.status(201).json({
      success: true,
      message: 'Emergency SOS activated successfully',
      incident: populatedIncident,
      contactsNotified: populatedIncident.emergencyContacts.length
    });

  } catch (error) {
    console.error('Emergency SOS error:', error);
    res.status(500).json({ 
      success: false,
      message: error.message 
    });
  }
});

// Get user's emergency incidents
router.get('/incidents', async (req, res) => {
  try {
    const incidents = await EmergencyIncident.find({ userId: req.user.id })
      .populate('emergencyContacts', 'name phone email relationship')
      .sort({ triggeredAt: -1 });

    res.json({
      success: true,
      data: incidents
    });
  } catch (error) {
    console.error('Get emergency incidents error:', error);
    res.status(500).json({ 
      success: false,
      message: error.message 
    });
  }
});

// Update emergency incident status
router.patch('/incidents/:id/status', async (req, res) => {
  try {
    const { status } = req.body;
    const incident = await EmergencyIncident.findOne({
      _id: req.params.id,
      userId: req.user.id
    });

    if (!incident) {
      return res.status(404).json({
        success: false,
        message: 'Emergency incident not found'
      });
    }

    incident.status = status;
    if (status === 'resolved') {
      incident.resolvedAt = new Date();
    }

    await incident.save();

    res.json({
      success: true,
      message: `Emergency incident ${status}`,
      incident
    });
  } catch (error) {
    console.error('Update emergency status error:', error);
    res.status(500).json({ 
      success: false,
      message: error.message 
    });
  }
});

// Get active emergency incidents (for security/responders)
router.get('/active', async (req, res) => {
  try {
    // This could be protected with role-based auth for security personnel
    const activeIncidents = await EmergencyIncident.find({ status: 'active' })
      .populate('userId', 'name phone email profilePicture')
      .populate('emergencyContacts', 'name phone email')
      .sort({ triggeredAt: -1 });

    res.json({
      success: true,
      data: activeIncidents
    });
  } catch (error) {
    console.error('Get active emergencies error:', error);
    res.status(500).json({ 
      success: false,
      message: error.message 
    });
  }
});

// Helper function to notify emergency contacts
async function notifyEmergencyContacts(incident) {
  try {
    const { emergencyContacts, userId, location } = incident;
    const [lng, lat] = location.coordinates;
    const googleMapsUrl = `https://maps.google.com/?q=${lat},${lng}`;
    
    console.log('=== EMERGENCY SOS NOTIFICATIONS ===');
    console.log('User in distress:', userId.name || userId.email);
    console.log('Location:', { lat, lng });
    console.log('Contacts to notify:', emergencyContacts.length);

    let successfulNotifications = 0;

    // Send notifications to each contact
    for (const contact of emergencyContacts) {
      try {
        if (contact.phone) {
          await smsService.sendEmergencySMS(
            contact.phone,
            userId.name || 'A SafeRoute user',
            googleMapsUrl
          );
          successfulNotifications++;
          console.log(`✅ SMS sent to ${contact.name} (${contact.phone})`);
        }
      } catch (contactError) {
        console.error(`❌ Failed to notify ${contact.name}:`, contactError.message);
      }
    }

    // Update notification status
    await EmergencyIncident.findByIdAndUpdate(incident._id, {
      'notificationsSent.sms': successfulNotifications > 0,
      'notificationsSent.count': successfulNotifications
    });

    console.log(`=== ${successfulNotifications}/${emergencyContacts.length} NOTIFICATIONS SENT ===`);
    
    return successfulNotifications;
    
  } catch (error) {
    console.error('Error in emergency notification system:', error);
    throw error;
  }
}

// Helper function to send individual notifications
async function sendEmergencyNotification(contact, user, location) {
  try {
    const [lng, lat] = location.coordinates;
    const googleMapsUrl = `https://maps.google.com/?q=${lat},${lng}`;
    
    // SMS Notification
    if (contact.phone) {
      const message = `🚨 EMERGENCY ALERT: ${user.name || 'A user'} has triggered an emergency SOS. Their location: ${googleMapsUrl}. Please check on them immediately!`;
      
      // TODO: Integrate with SMS service (Twilio, Africa's Talking, etc.)
      console.log(`SMS to ${contact.name} (${contact.phone}): ${message}`);
      
      // Example with Africa's Talking (Kenya):
      // await africasTalking.SMS.send({
      //   to: contact.phone,
      //   message: message
      // });
    }

    // Email Notification (if you have email setup)
    if (contact.email) {
      // TODO: Send email notification
      console.log(`Email to ${contact.name} (${contact.email}): Emergency alert sent`);
    }

    console.log(`✅ Notified ${contact.name} via SMS`);
    
  } catch (error) {
    console.error(`Failed to notify ${contact.name}:`, error);
  }
}

module.exports = router;