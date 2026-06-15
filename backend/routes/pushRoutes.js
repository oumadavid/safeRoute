const express = require('express');
const router = express.Router();
const pushService = require('../services/pushNotificationService');
const { protect } = require('../middlewares/auth');

// Public — needed before login to get the VAPID key for subscription setup
router.get('/vapid-public-key', (req, res) => {
  res.json({ publicKey: process.env.VAPID_PUBLIC_KEY });
});

// All routes below require authentication
router.use(protect);

// POST /push/subscribe — save push subscription for the logged-in user
router.post('/subscribe', async (req, res) => {
  try {
    const subscription = req.body;
    if (!subscription || !subscription.endpoint) {
      return res.status(400).json({ error: 'Invalid subscription object' });
    }

    await pushService.saveSubscription(req.user._id.toString(), subscription);
    res.status(201).json({ message: 'Subscription saved' });
  } catch (error) {
    console.error('[push] subscribe error:', error);
    res.status(500).json({ error: 'Failed to save subscription' });
  }
});

// POST /push/unsubscribe — remove push subscription for the logged-in user
router.post('/unsubscribe', async (req, res) => {
  try {
    await pushService.removeSubscription(req.user._id.toString());
    res.json({ message: 'Unsubscribed' });
  } catch (error) {
    console.error('[push] unsubscribe error:', error);
    res.status(500).json({ error: 'Failed to unsubscribe' });
  }
});

// POST /push/test — send yourself a test notification
router.post('/test', async (req, res) => {
  try {
    const sent = await pushService.sendNotification(req.user._id.toString(), {
      title: 'SafeRoute Test',
      body: 'Push notifications are working correctly!',
      data: { url: '/dashboard' },
      tag: 'test',
    });

    if (sent) {
      res.json({ message: 'Test notification sent' });
    } else {
      res.status(404).json({ error: 'No subscription found for your account' });
    }
  } catch (error) {
    console.error('[push] test error:', error);
    res.status(500).json({ error: 'Failed to send test notification' });
  }
});

module.exports = router;
