const express = require('express');
const router = express.Router();
const pushService = require('../services/pushNotificationService');

// Subscribe to push notifications
router.post('/subscribe', async (req, res) => {
  try {
    const subscription = req.body;
    const userId = req.user?._id || req.body.userId; // Get from auth middleware or request
    
    if (!subscription || !subscription.endpoint) {
      return res.status(400).json({ error: 'Invalid subscription' });
    }

    await pushService.saveSubscription(userId, subscription);
    
    res.status(201).json({ 
      message: 'Subscription saved successfully',
      publicKey: process.env.VAPID_PUBLIC_KEY
    });
  } catch (error) {
    console.error('Subscription error:', error);
    res.status(500).json({ error: 'Failed to save subscription' });
  }
});

// Unsubscribe from push notifications
router.post('/unsubscribe', async (req, res) => {
  try {
    const userId = req.user?._id || req.body.userId;
    await pushService.removeSubscription(userId);
    
    res.json({ message: 'Unsubscribed successfully' });
  } catch (error) {
    console.error('Unsubscribe error:', error);
    res.status(500).json({ error: 'Failed to unsubscribe' });
  }
});

// Send test notification (protected route - admin only)
router.post('/test', async (req, res) => {
  try {
    const userId = req.user?._id;
    
    const payload = {
      title: 'Test Notification',
      body: 'This is a test notification from SafeRoute!',
      data: { url: '/dashboard' }
    };

    const sent = await pushService.sendNotification(userId, payload);
    
    if (sent) {
      res.json({ message: 'Test notification sent' });
    } else {
      res.status(404).json({ error: 'No subscription found' });
    }
  } catch (error) {
    console.error('Test notification error:', error);
    res.status(500).json({ error: 'Failed to send notification' });
  }
});

// Get VAPID public key
router.get('/vapid-public-key', (req, res) => {
  res.json({ publicKey: process.env.VAPID_PUBLIC_KEY });
});

module.exports = router;