// app.js loads on its own (no listen, no .env, no watcher) and keeps the server's basic behaviour.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startHarness } = require('./helpers/harness');

let h;
before(async () => { h = await startHarness(); });
after(async () => { await h.stop(); });

test('health check answers', async () => {
  const res = await h.api().get('/api/health');
  assert.equal(res.status, 200);
  assert.deepEqual(res.body, { status: 'ok' });
});

test('unknown routes get the JSON 404', async () => {
  const res = await h.api().get('/api/does-not-exist');
  assert.equal(res.status, 404);
  assert.equal(res.body.message, 'Route not found');
});

test('protected routes need a token, and accept a verified user', async () => {
  assert.equal((await h.api().get('/api/contacts')).status, 401);
  const { auth } = await h.createUser();
  const res = await h.api().get('/api/contacts').set(auth);
  assert.equal(res.status, 200);
  assert.deepEqual(res.body, []);
});

test('WhatsApp health reports the selected provider without secrets', async () => {
  const res = await h.api().get('/api/whatsapp/health');
  assert.equal(res.status, 200);
  assert.equal(res.body.provider, 'twilio');
  assert.ok(!JSON.stringify(res.body).includes(process.env.TWILIO_AUTH_TOKEN));
});
