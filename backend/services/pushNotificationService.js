const webpush = require('web-push');

// Configure web-push with VAPID keys
webpush.setVapidDetails(
  process.env.VAPID_SUBJECT || 'mailto:contact@saferoute.com',
  process.env.VAPID_PUBLIC_KEY,
  process.env.VAPID_PRIVATE_KEY
);

class PushNotificationService {
  constructor() {
    this.subscriptions = new Map(); // In production, use a database
  }

  // Store subscription
  async saveSubscription(userId, subscription) {
    this.subscriptions.set(userId, subscription);
    // In production: save to database
    // await Subscription.create({ userId, subscription });
    return subscription;
  }

  // Get subscription
  async getSubscription(userId) {
    return this.subscriptions.get(userId);
    // In production: retrieve from database
    // return await Subscription.findOne({ userId });
  }

  // Remove subscription
  async removeSubscription(userId) {
    this.subscriptions.delete(userId);
    // In production: delete from database
    // await Subscription.deleteOne({ userId });
  }

  // Send notification to a user
  async sendNotification(userId, payload) {
    try {
      const subscription = await this.getSubscription(userId);
      
      if (!subscription) {
        console.log(`No subscription found for user ${userId}`);
        return false;
      }

      const notificationPayload = JSON.stringify({
        title: payload.title,
        body: payload.body,
        icon: '/pwa-192x192.png',
        badge: '/pwa-64x64.png',
        data: payload.data || {},
        actions: payload.actions || []
      });

      await webpush.sendNotification(subscription, notificationPayload);
      console.log(`Notification sent to user ${userId}`);
      return true;
    } catch (error) {
      console.error('Error sending notification:', error);
      
      // If subscription is invalid, remove it
      if (error.statusCode === 410) {
        await this.removeSubscription(userId);
      }
      
      return false;
    }
  }

  // Send notification to multiple users
  async sendBulkNotifications(userIds, payload) {
    const results = await Promise.allSettled(
      userIds.map(userId => this.sendNotification(userId, payload))
    );

    const successful = results.filter(r => r.status === 'fulfilled' && r.value).length;
    console.log(`Sent ${successful}/${userIds.length} notifications`);
    
    return { successful, total: userIds.length };
  }

  // Send notification to all subscribers
  async sendBroadcast(payload) {
    const userIds = Array.from(this.subscriptions.keys());
    return await this.sendBulkNotifications(userIds, payload);
  }
}

module.exports = new PushNotificationService();