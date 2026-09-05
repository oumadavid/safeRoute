const Notification = require('../models/Notification');
const User = require('../models/User');
const pushService = require('./pushNotificationService');

const NEARBY_METERS = 3000;
const LOCATION_STALE_MS = 24 * 60 * 60 * 1000;
const MAX_NEARBY = 200;

const TYPE_PREF = {
  incident_alert: 'incidentNearby',
  incident_nearby: 'incidentNearby',
  incident_resolved: 'incidentNearby',
  live_share: 'liveShare',
  checkin_expired: 'checkinExpired',
  checkin_reminder: 'checkinReminder',
};

let io = null;

exports.attachIo = (socketIo) => {
  io = socketIo;
};

exports.getIo = () => io;

const toId = (value) => (value == null ? '' : String(value));

const serialize = (notification) => {
  const item = notification.toObject ? notification.toObject() : notification;
  return {
    _id: item._id,
    userId: item.userId,
    type: item.type,
    title: item.title,
    message: item.message,
    isRead: !!item.isRead,
    relatedId: item.relatedId,
    actionUrl: item.actionUrl,
    createdAt: item.createdAt,
  };
};

exports.serialize = serialize;

const haversineMeters = (lat1, lng1, lat2, lng2) => {
  const R = 6371000;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

const typeAllowed = (prefs, type) => {
  const key = TYPE_PREF[type];
  if (!key) return true;
  return prefs[key] !== false;
};

const emitNew = (userId, notification) => {
  if (!io || !userId) return;
  io.to(`user-${userId}`).emit('new-notification', serialize(notification));
};

/**
 * Write an inbox row (unless skipInbox), emit to the user's socket room,
 * and send a web-push if they left push on.
 */
exports.notifyUser = async ({
  userId,
  type,
  title,
  message,
  relatedId,
  actionUrl,
  pushTitle,
  pushBody,
  pushUrl,
  pushTag,
  skipInbox = false,
  force = false,
  prefsUser = null,
} = {}) => {
  if (!userId || !type || !title || !message) {
    return { skipped: true, reason: 'invalid' };
  }

  const user = prefsUser || await User.findById(userId).select('isActive notificationSettings').lean();
  if (!user || user.isActive === false) {
    return { skipped: true, reason: 'inactive' };
  }

  const prefs = user.notificationSettings || {};
  if (!force && !typeAllowed(prefs, type)) {
    return { skipped: true, reason: 'type' };
  }

  let notification = null;
  if (!skipInbox) {
    notification = await Notification.create({
      userId,
      type,
      title,
      message,
      relatedId,
      actionUrl,
    });
    emitNew(toId(userId), notification);
  }

  if (prefs.push !== false) {
    pushService
      .sendNotification(toId(userId), {
        title: pushTitle || title,
        body: pushBody || message,
        data: { url: pushUrl || actionUrl || '/notifications' },
        tag: pushTag || `saferoute-${type}-${relatedId || userId}`,
      })
      .catch(() => undefined);
  }

  return { skipped: false, notification, prefs };
};

const nearbyUserIds = async (lat, lng, excludeId) => {
  const ids = new Set();
  const staleBefore = new Date(Date.now() - LOCATION_STALE_MS);
  const exclude = excludeId ? { _id: { $ne: excludeId } } : {};

  try {
    const byPing = await User.find({
      ...exclude,
      isActive: { $ne: false },
      lastKnownLocationAt: { $gte: staleBefore },
      lastKnownLocation: {
        $near: {
          $geometry: { type: 'Point', coordinates: [lng, lat] },
          $maxDistance: NEARBY_METERS,
        },
      },
    })
      .select('_id')
      .limit(MAX_NEARBY)
      .lean();

    for (const user of byPing) ids.add(toId(user._id));
  } catch (err) {
    console.error('[notify] nearby ping query failed:', err.message);
  }

  if (ids.size >= MAX_NEARBY) return [...ids];

  const degreePad = NEARBY_METERS / 111000;
  try {
    const bySaved = await User.find({
      ...exclude,
      isActive: { $ne: false },
      savedLocations: {
        $elemMatch: {
          lat: { $gte: lat - degreePad, $lte: lat + degreePad },
          lng: { $gte: lng - degreePad, $lte: lng + degreePad },
        },
      },
    })
      .select('_id savedLocations')
      .limit(MAX_NEARBY)
      .lean();

    for (const user of bySaved) {
      if (ids.size >= MAX_NEARBY) break;
      const hit = (user.savedLocations || []).some(
        (loc) =>
          typeof loc.lat === 'number' &&
          typeof loc.lng === 'number' &&
          haversineMeters(lat, lng, loc.lat, loc.lng) <= NEARBY_METERS
      );
      if (hit) ids.add(toId(user._id));
    }
  } catch (err) {
    console.error('[notify] nearby saved-place query failed:', err.message);
  }

  return [...ids];
};

exports.notifyNearbyIncident = async ({ incident, reporterId } = {}) => {
  if (!incident?.location?.coordinates) return { notified: 0, userIds: [] };

  const [lng, lat] = incident.location.coordinates;
  const typeLabel = String(incident.type || 'incident').replace(/_/g, ' ');
  const title = `Nearby ${typeLabel}`;
  const rawMessage = incident.description
    ? String(incident.description)
    : `A ${typeLabel} was reported near you.`;
  const message = rawMessage.slice(0, 500);

  const userIds = await nearbyUserIds(lat, lng, reporterId);
  if (!userIds.length) return { notified: 0, candidates: 0, userIds: [] };

  const users = await User.find({
    _id: { $in: userIds },
    isActive: { $ne: false },
  })
    .select('_id notificationSettings isActive')
    .lean();

  const results = await Promise.allSettled(
    users.map((user) =>
      exports.notifyUser({
        userId: user._id,
        type: 'incident_nearby',
        title,
        message,
        relatedId: incident._id,
        actionUrl: `/dashboard?incident=${incident._id}`,
        pushTitle: 'Incident near you',
        pushBody: title,
        pushTag: `incident-${incident._id}`,
        prefsUser: user,
      })
    )
  );

  const notified = results.filter((r) => r.status === 'fulfilled' && r.value && !r.value.skipped).length;
  return { notified, candidates: userIds.length, userIds };
};
