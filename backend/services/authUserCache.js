const cache = require('./memoryCache');

const TTL_MS = 30_000;
const SELECT =
  '_id email emailVerified role isActive isPremium createdAt firstName lastName username appSettings notificationSettings';

const keyFor = (id) => `auth-user:${String(id)}`;

const copyUser = (user) => ({
  ...user,
  _id: user._id,
  id: String(user._id),
  appSettings: user.appSettings ? { ...user.appSettings } : undefined,
  notificationSettings: user.notificationSettings ? { ...user.notificationSettings } : undefined,
});

async function load(id) {
  if (!id) return null;
  const key = keyFor(id);
  const hit = cache.get(key);
  if (hit !== undefined) return copyUser(hit);

  const User = require('../models/User');
  const user = await User.findById(id).select(SELECT).lean();
  if (!user) return null;
  cache.set(key, user, TTL_MS);
  return copyUser(user);
}

function invalidate(id) {
  if (!id) return;
  cache.del(keyFor(id));
}

module.exports = { load, invalidate, TTL_MS };
