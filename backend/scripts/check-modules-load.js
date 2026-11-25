/**
 * Loads every backend module without starting the server or connecting to MongoDB.
 * Catches syntax errors, broken require paths and load-time crashes anywhere in the API.
 * Needs no real secrets: web-push refuses to load without VAPID keys, so throwaway keys
 * are generated for this process only when none are set.
 */
const fs = require('fs');
const path = require('path');
const webPush = require('web-push');

if (!process.env.VAPID_PUBLIC_KEY || !process.env.VAPID_PRIVATE_KEY) {
  const keys = webPush.generateVAPIDKeys();
  process.env.VAPID_PUBLIC_KEY = keys.publicKey;
  process.env.VAPID_PRIVATE_KEY = keys.privateKey;
}

const root = path.resolve(__dirname, '..');
const dirs = ['models', 'services', 'middlewares', 'controllers', 'routes'];
const failures = [];
let loaded = 0;

for (const dir of dirs) {
  const full = path.join(root, dir);
  if (!fs.existsSync(full)) continue;
  for (const file of fs.readdirSync(full).filter((name) => name.endsWith('.js')).sort()) {
    try {
      require(path.join(full, file));
      loaded += 1;
    } catch (err) {
      failures.push(`${dir}/${file}: ${String(err && err.message).split('\n')[0]}`);
    }
  }
}

// The assembled Express app (routes mounted in order), without starting the server.
try {
  require(path.join(root, 'app.js'));
  loaded += 1;
} catch (err) {
  failures.push(`app.js: ${String(err && err.message).split('\n')[0]}`);
}

if (failures.length) {
  console.error(`${failures.length} backend module(s) failed to load:\n  ${failures.join('\n  ')}`);
  process.exit(1);
}
console.log(`loaded ${loaded} backend modules`);
// Some modules open timers or pools on load; exit explicitly.
process.exit(0);
