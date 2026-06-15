const webpush = require('web-push');
const PushSubscription = require('../models/PushSubscription');

webpush.setVapidDetails(
  process.env.VAPID_SUBJECT || 'mailto:contact@saferoute.com',
  process.env.VAPID_PUBLIC_KEY,
  process.env.VAPID_PRIVATE_KEY
);

class PushNotificationService {
  async saveSubscription(userId, subscription) {
    await PushSubscription.findOneAndUpdate(
      { userId },
      { userId, subscription },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
    return subscription;
  }

  async getSubscription(userId) {
    const doc = await PushSubscription.findOne({ userId }).lean();
    return doc?.subscription || null;
  }

  async removeSubscription(userId) {
    await PushSubscription.deleteOne({ userId });
  }

  async sendNotification(userId, payload) {
    try {
      const subscription = await this.getSubscription(userId);
      if (!subscription) return false;

      const notificationPayload = JSON.stringify({
        title: payload.title,
        body: payload.body,
        icon: payload.icon || '/pwa-192x192.png',
        badge: payload.badge || '/pwa-64x64.png',
        data: payload.data || {},
        actions: payload.actions || [],
        tag: payload.tag || 'saferoute',
      });

      await webpush.sendNotification(subscription, notificationPayload);
      console.log(`[push] Notification sent to user ${userId}`);
      return true;
    } catch (error) {
      // 410 Gone or 404 = subscription expired — remove it
      if (error.statusCode === 410 || error.statusCode === 404) {
        await this.removeSubscription(userId);
      }
      console.error(`[push] Error for user ${userId}:`, error.message);
      return false;
    }
  }

  async sendBulkNotifications(userIds, payload) {
    const results = await Promise.allSettled(
      userIds.map(userId => this.sendNotification(userId, payload))
    );
    const successful = results.filter(r => r.status === 'fulfilled' && r.value).length;
    console.log(`[push] Sent ${successful}/${userIds.length}`);
    return { successful, total: userIds.length };
  }

  async sendBroadcast(payload) {
    const docs = await PushSubscription.find({}).select('userId').lean();
    return this.sendBulkNotifications(docs.map(d => d.userId.toString()), payload);
  }
}

module.exports = new PushNotificationService();
