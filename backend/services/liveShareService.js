const crypto = require('crypto');
const LiveShare = require('../models/LiveShare');
const User = require('../models/User');
const Notification = require('../models/Notification');
const emailService = require('./emailService');
const pushService = require('./pushNotificationService');

const MAX_TRAIL = 40;
const MIN_MOVE_M = 12;
const FRESH_MS = 90 * 1000;
const MAX_INVITES = 8;
const DEFAULT_MINUTES = { sos: 45, walk: 30, checkin: 30 };

let io = null;

exports.attachIo = (socketIo) => {
  io = socketIo;
};

const trimSlash = (value) => String(value || '').replace(/\/+$/, '');

exports.clientOrigin = () => {
  if (process.env.CLIENT_URL) return trimSlash(process.env.CLIENT_URL);
  if (process.env.NODE_ENV !== 'production') return 'http://localhost:8080';
  return 'https://safe-route-alpha.vercel.app';
};

exports.liveUrl = (token) => `${exports.clientOrigin()}/live/${token}`;

const makeToken = () => crypto.randomBytes(24).toString('base64url');

const haversineM = (a, b) => {
  const R = 6371000;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const x =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
};

const displayName = (user) => {
  const full = `${user?.firstName || ''} ${user?.lastName || ''}`.trim();
  return full || user?.username || 'A SafeRoute user';
};

const isFresh = (updatedAt) =>
  Boolean(updatedAt) && Date.now() - new Date(updatedAt).getTime() < FRESH_MS;

const publicLocation = (session) => {
  if (!session.includeLocation || session.lastLocation?.lat == null) return null;
  return {
    lat: session.lastLocation.lat,
    lng: session.lastLocation.lng,
    accuracy: session.lastLocation.accuracy ?? null,
    updatedAt: session.lastLocation.updatedAt,
    live: isFresh(session.lastLocation.updatedAt),
  };
};

const toPublic = (session, sharer) => ({
  kind: session.kind,
  status: session.status,
  expiresAt: session.expiresAt,
  destination: session.destination || '',
  sharerName: displayName(sharer),
  location: publicLocation(session),
  trail: session.includeLocation
    ? (session.trail || []).map((p) => ({ lat: p.lat, lng: p.lng }))
    : [],
});

const toOwner = (session) => ({
  _id: session._id,
  kind: session.kind,
  status: session.status,
  expiresAt: session.expiresAt,
  destination: session.destination || '',
  token: session.token,
  liveUrl: exports.liveUrl(session.token),
  includeLocation: session.includeLocation,
  location: publicLocation(session),
  invitedCount: (session.invitedUserIds?.length || 0) + (session.invitedEmails?.length || 0),
});

const emitUpdate = (session, sharer) => {
  if (!io || !session?.token) return;
  io.to(`live-${session.token}`).emit('live-location', toPublic(session, sharer));
};

exports.expireStale = async () => {
  await LiveShare.updateMany(
    { status: 'active', expiresAt: { $lte: new Date() } },
    { $set: { status: 'expired', stoppedAt: new Date() } }
  );
};

exports.stopActiveForUser = async (userId, reason = 'stopped') => {
  const status = reason === 'expired' ? 'expired' : 'stopped';
  await LiveShare.updateMany(
    { userId, status: 'active' },
    { $set: { status, stoppedAt: new Date() } }
  );
};

exports.stopByCheckinId = async (checkinId) => {
  if (!checkinId) return;
  await LiveShare.updateMany(
    { checkinId, status: 'active' },
    { $set: { status: 'stopped', stoppedAt: new Date() } }
  );
};

exports.extendByCheckinId = async (checkinId, expiresAt) => {
  if (!checkinId || !expiresAt) return;
  await LiveShare.updateMany(
    { checkinId, status: 'active' },
    { $set: { expiresAt } }
  );
};

exports.getActiveForUser = async (userId) => {
  await exports.expireStale();
  return LiveShare.findOne({
    userId,
    status: 'active',
    expiresAt: { $gt: new Date() },
  });
};

exports.startSession = async ({
  user,
  kind,
  durationMinutes,
  destination,
  includeLocation = true,
  coords,
  contactIds = [],
  checkinId,
  incidentId,
}) => {
  await exports.stopActiveForUser(user._id);

  const minutes = Math.min(
    Math.max(Number(durationMinutes) || DEFAULT_MINUTES[kind] || 30, 5),
    180
  );
  const expiresAt = new Date(Date.now() + minutes * 60 * 1000);
  const token = makeToken();

  const lastLocation =
    includeLocation && coords && Number.isFinite(coords.lat) && Number.isFinite(coords.lng)
      ? {
          lat: coords.lat,
          lng: coords.lng,
          accuracy: coords.accuracy ?? null,
          updatedAt: new Date(),
        }
      : undefined;

  const session = await LiveShare.create({
    userId: user._id,
    token,
    kind,
    status: 'active',
    expiresAt,
    destination: destination || '',
    includeLocation: Boolean(includeLocation),
    lastLocation,
    trail:
      lastLocation
        ? [{ lat: lastLocation.lat, lng: lastLocation.lng, at: lastLocation.updatedAt }]
        : [],
    contactIds,
    checkinId,
    incidentId,
  });

  return session;
};

exports.ping = async (userId, sessionId, { lat, lng, accuracy }) => {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    const err = new Error('lat and lng are required');
    err.status = 400;
    throw err;
  }
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) {
    const err = new Error('Invalid coordinates');
    err.status = 400;
    throw err;
  }

  const session = await LiveShare.findOne({
    _id: sessionId,
    userId,
    status: 'active',
    expiresAt: { $gt: new Date() },
  });
  if (!session) {
    const err = new Error('No active live share');
    err.status = 404;
    throw err;
  }
  if (!session.includeLocation) return session;

  const next = { lat, lng, accuracy: Number.isFinite(accuracy) ? accuracy : null, updatedAt: new Date() };
  const prev = session.lastLocation;
  session.lastLocation = next;

  if (!prev || haversineM(prev, next) >= MIN_MOVE_M) {
    session.trail = [...(session.trail || []), { lat, lng, at: next.updatedAt }].slice(-MAX_TRAIL);
  }
  await session.save();

  const sharer = await User.findById(userId).select('firstName lastName username').lean();
  emitUpdate(session, sharer || {});
  return session;
};

exports.stopSession = async (userId, sessionId) => {
  const session = await LiveShare.findOne({ _id: sessionId, userId, status: 'active' });
  if (!session) {
    const err = new Error('No active live share');
    err.status = 404;
    throw err;
  }
  session.status = 'stopped';
  session.stoppedAt = new Date();
  await session.save();
  const sharer = await User.findById(userId).select('firstName lastName username').lean();
  emitUpdate(session, sharer || {});
  return session;
};

exports.getPublicByToken = async (token) => {
  await exports.expireStale();
  const session = await LiveShare.findOne({ token }).populate(
    'userId',
    'firstName lastName username'
  );
  if (!session) return null;
  if (session.status !== 'active' || session.expiresAt <= new Date()) {
    return {
      status: session.status === 'active' ? 'expired' : session.status,
      kind: session.kind,
      expiresAt: session.expiresAt,
      sharerName: displayName(session.userId),
      location: null,
      trail: [],
      destination: session.destination || '',
    };
  }
  return toPublic(session, session.userId);
};

exports.listWatching = async (viewerId) => {
  await exports.expireStale();
  const sessions = await LiveShare.find({
    invitedUserIds: viewerId,
    status: 'active',
    expiresAt: { $gt: new Date() },
  }).populate('userId', 'firstName lastName username');

  return sessions.map((session) => ({
    _id: session._id,
    token: session.token,
    liveUrl: exports.liveUrl(session.token),
    ...toPublic(session, session.userId),
  }));
};

exports.inviteByEmail = async (user, sessionId, rawEmail) => {
  const email = String(rawEmail || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    const err = new Error('Enter a valid email address');
    err.status = 400;
    throw err;
  }

  const session = await LiveShare.findOne({
    _id: sessionId,
    userId: user._id,
    status: 'active',
    expiresAt: { $gt: new Date() },
  });
  if (!session) {
    const err = new Error('No active live share');
    err.status = 404;
    throw err;
  }

  const inviteCount = (session.invitedUserIds?.length || 0) + (session.invitedEmails?.length || 0);
  if (inviteCount >= MAX_INVITES) {
    const err = new Error('You can invite up to 8 people on one share');
    err.status = 400;
    throw err;
  }

  const sharerName = displayName(user);
  const url = exports.liveUrl(session.token);
  const kindLabel = session.kind === 'sos' ? 'emergency SOS' : session.kind === 'checkin' ? 'safety check-in' : 'walk';

  if (email === String(user.email || '').toLowerCase()) {
    const err = new Error('You cannot invite yourself');
    err.status = 400;
    throw err;
  }

  const friend = await User.findOne({ email, emailVerified: true }).select(
    '_id firstName lastName email notificationSettings'
  );

  if (friend) {
    const already = session.invitedUserIds.some((id) => String(id) === String(friend._id));
    if (!already) session.invitedUserIds.push(friend._id);
    await session.save();

    await Notification.create({
      userId: friend._id,
      type: 'system',
      title: `${sharerName} is sharing their location`,
      message: `They started a ${kindLabel}. Open the live map to follow along. Sharing stops automatically.`,
      actionUrl: `/live/${session.token}`,
      relatedId: session._id,
    });

    if (friend.notificationSettings?.push !== false) {
      pushService
        .sendNotification(String(friend._id), {
          title: `${sharerName} is sharing a ${kindLabel}`,
          body: 'Open SafeRoute to see their live location.',
          data: { url: `/live/${session.token}` },
          tag: `live-share-${session._id}`,
        })
        .catch(() => undefined);
    }

    await emailService.sendLiveShareInviteEmail(
      friend.email,
      friend.firstName || 'there',
      sharerName,
      url,
      kindLabel,
      true
    );
    return { invited: 'user', name: friend.firstName };
  }

  if (!session.invitedEmails.includes(email)) session.invitedEmails.push(email);
  await session.save();
  await emailService.sendLiveShareInviteEmail(email, 'there', sharerName, url, kindLabel, false);
  return { invited: 'email' };
};

exports.addMatchingAppUsers = async (session, emails) => {
  const cleaned = [...new Set((emails || []).map((e) => String(e || '').trim().toLowerCase()).filter(Boolean))];
  if (!cleaned.length) return session;
  const users = await User.find({ email: { $in: cleaned }, emailVerified: true }).select('_id');
  const existing = new Set((session.invitedUserIds || []).map((id) => String(id)));
  for (const u of users) {
    if (!existing.has(String(u._id))) session.invitedUserIds.push(u._id);
  }
  await session.save();
  return session;
};

exports.toOwner = toOwner;
exports.toPublic = toPublic;
exports.displayName = displayName;
exports.DEFAULT_MINUTES = DEFAULT_MINUTES;
