// Sprint 2 "done when": a user can connect a number, stop messages, and start them again —
// through the app API and through WhatsApp commands.
const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { startHarness, twilioInbound } = require('./helpers/harness');

let h;
let Identity;
let LinkCode;
let outbound;
before(async () => {
  h = await startHarness();
  Identity = h.mongoose.model('WhatsAppIdentity');
  LinkCode = h.mongoose.model('WhatsAppLinkCode');
  outbound = require('../services/whatsappOutbound');
});
after(async () => { await h.stop(); });
beforeEach(async () => { await h.reset(); });

let n = 0;
async function say(bsuid, body) {
  n += 1;
  await h.twilioMessage(twilioInbound({ sid: `SMacct${n}`, from: bsuid, bsuid, body }));
  await h.settle();
}

test('the endpoints need a signed-in user', async () => {
  assert.equal((await h.api().post('/api/whatsapp/link')).status, 401);
  assert.equal((await h.api().get('/api/whatsapp/status')).status, 401);
  assert.equal((await h.api().delete('/api/whatsapp/link')).status, 401);
});

test('WhatsApp is off by default and cannot be switched on before linking', async () => {
  const { auth } = await h.createUser();
  assert.equal((await h.api().get('/api/user/notifications').set(auth)).body.whatsapp, false);
  const status = await h.api().get('/api/whatsapp/status').set(auth);
  assert.equal(status.body.linked, false);
  assert.equal(status.body.enabled, false);
  const on = await h.api().put('/api/user/notifications').set(auth).send({ whatsapp: true });
  assert.equal(on.status, 409);
  assert.equal(on.body.code, 'WHATSAPP_NOT_LINKED');
  assert.equal((await h.api().get('/api/user/notifications').set(auth)).body.whatsapp, false);
});

test('POST /link returns a 15-minute code, the command and a wa.me link; only a hash is stored', async () => {
  const { auth } = await h.createUser();
  const res = await h.api().post('/api/whatsapp/link').set(auth);
  assert.equal(res.status, 201);
  assert.match(res.body.code, /^[A-HJ-NP-Z2-9]{8}$/);
  assert.equal(res.body.command, `LINK ${res.body.code}`);
  assert.equal(res.body.botNumber, '+14155238886');
  assert.equal(res.body.waLink, `https://wa.me/14155238886?text=LINK%20${res.body.code}`);
  const minutes = (new Date(res.body.expiresAt) - Date.now()) / 60000;
  assert.ok(minutes > 14 && minutes <= 15, `expires in ${minutes} minutes`);
  const stored = await LinkCode.find().lean();
  assert.equal(stored.length, 1);
  assert.ok(!JSON.stringify(stored).includes(res.body.code), 'the plain code is not stored');
  assert.equal((await h.api().get('/api/whatsapp/status').set(auth)).body.pendingCodeExpiresAt !== null, true);
});

test('connect, stop and start again — from the app and from WhatsApp', async () => {
  const { user, auth } = await h.createUser({ firstName: 'Amina' });

  // Connect
  const { body: link } = await h.api().post('/api/whatsapp/link').set(auth);
  await say('KE.2000', link.command);
  let status = (await h.api().get('/api/whatsapp/status').set(auth)).body;
  assert.equal(status.linked, true);
  assert.equal(status.optIn.status, 'opted_in');
  assert.equal(status.enabled, true);
  assert.equal(status.windowOpen, true);
  const identity = async () => Identity.findOne({ userId: user._id }).lean();
  const message = async () => outbound.sendWhatsApp({ identity: await identity(), kind: 'message', body: 'test' });
  assert.equal((await message()).status, 'sent');

  // Stop from the app
  const off = await h.api().put('/api/user/notifications').set(auth).send({ whatsapp: false });
  assert.equal(off.status, 200);
  assert.equal(off.body.whatsapp, false);
  assert.equal((await identity()).optIn.status, 'opted_out');
  assert.equal((await identity()).optIn.source, 'app');
  assert.equal((await message()).reason, 'opted_out');

  // Start again from the app
  const on = await h.api().put('/api/user/notifications').set(auth).send({ whatsapp: true });
  assert.equal(on.body.whatsapp, true);
  assert.equal((await identity()).optIn.status, 'opted_in');
  assert.equal((await message()).status, 'sent');

  // Stop and start from WhatsApp
  await say('KE.2000', 'STOP');
  assert.equal((await h.api().get('/api/user/notifications').set(auth)).body.whatsapp, false);
  assert.equal((await message()).reason, 'opted_out');
  await say('KE.2000', 'START');
  assert.equal((await h.api().get('/api/user/notifications').set(auth)).body.whatsapp, true);

  const log = (await identity()).consentLog.map((e) => `${e.action}/${e.source}`);
  assert.deepEqual(log, ['opt_in/whatsapp', 'opt_out/app', 'opt_in/app', 'opt_out/whatsapp', 'opt_in/whatsapp']);
});

test('other settings still save alongside WhatsApp, and SMS/email settings are untouched', async () => {
  const { auth } = await h.createUser();
  const res = await h.api().put('/api/user/notifications').set(auth).send({ sms: true, whatsapp: false });
  assert.equal(res.status, 200);
  assert.equal(res.body.sms, true);
  assert.equal(res.body.email, true);
  assert.equal(res.body.whatsapp, false);
});

test('disconnecting unlinks the WhatsApp and turns the setting off', async () => {
  const { user, auth } = await h.createUser();
  const { body: link } = await h.api().post('/api/whatsapp/link').set(auth);
  await say('KE.2100', link.command);
  const res = await h.api().delete('/api/whatsapp/link').set(auth);
  assert.equal(res.status, 200);
  assert.equal(res.body.linked, false);
  assert.equal(res.body.enabled, false);
  assert.equal(await Identity.countDocuments({ userId: user._id }), 0);
  assert.equal((await Identity.findOne({ bsuid: 'KE.2100' }).lean()).optIn.status, 'opted_in', 'the person keeps their own consent');
});

test('asking for too many codes gets 429', async () => {
  const { auth } = await h.createUser();
  for (let i = 0; i < 10; i += 1) assert.equal((await h.api().post('/api/whatsapp/link').set(auth)).status, 201);
  assert.equal((await h.api().post('/api/whatsapp/link').set(auth)).status, 429);
});
