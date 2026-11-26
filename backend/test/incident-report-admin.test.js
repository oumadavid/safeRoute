// Sprint 6: nearby alerts wait for the cancel window and need a location; reports without a location
// stay off the map; admins see the media and the machine-generated transcript.
const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { startHarness, twilioInbound } = require('./helpers/harness');

let h;
let Identity;
let Incident;
let Notification;
let User;
let watcher;
before(async () => {
  h = await startHarness();
  Identity = h.mongoose.model('WhatsAppIdentity');
  Incident = h.mongoose.model('Incident');
  Notification = h.mongoose.model('Notification');
  User = h.mongoose.model('User');
  watcher = require('../services/checkinWatcher');
});
after(async () => { await h.stop(); });
beforeEach(async () => { await h.reset(); });

let n = 0;
async function say(bsuid, body, extra = {}) {
  n += 1;
  await h.twilioMessage(twilioInbound({ sid: `SMad${n}`, from: bsuid, bsuid, body, ...extra }));
  await h.settle();
}
const here = { type: 'Point', coordinates: [37.0144, -1.1016] };

async function setup({ withLocation = true } = {}) {
  const s = await h.createUser({ firstName: 'Amina', lastName: 'Test' });
  const wa = await Identity.create({ provider: 'twilio', bsuid: `KE.amina${++n}`, userId: s.user._id, optIn: { status: 'opted_in' }, lastInboundAt: new Date() });
  if (withLocation) await User.updateOne({ _id: s.user._id }, { $set: { lastKnownLocation: here, lastKnownLocationAt: new Date() } });
  const neighbour = await h.createUser({ firstName: 'Nia' });
  await User.updateOne({ _id: neighbour.user._id }, { $set: { lastKnownLocation: here, lastKnownLocationAt: new Date() } });
  return { ...s, wa, neighbour };
}
const nearbyAlerts = (user) => Notification.countDocuments({ userId: user._id, type: 'incident_nearby' });
const afterWindow = () => new Date(Date.now() + 6 * 60 * 1000);

test('nearby users are alerted only after the 5-minute cancel window, once', async () => {
  const f = await setup();
  await say(f.wa.bsuid, 'REPORT theft bag snatched');
  await watcher.runOnce(new Date());
  assert.equal(await nearbyAlerts(f.neighbour.user), 0, 'not during the cancel window');

  await Promise.all([watcher.runOnce(afterWindow()), watcher.runOnce(afterWindow())]);
  assert.equal(await nearbyAlerts(f.neighbour.user), 1, 'once, even with two watcher passes');
  await watcher.runOnce(afterWindow());
  assert.equal(await nearbyAlerts(f.neighbour.user), 1);
  assert.equal(await nearbyAlerts(f.user), 0, 'not the reporter');
});

test('a cancelled report never alerts anyone', async () => {
  const f = await setup();
  await say(f.wa.bsuid, 'REPORT theft');
  await say(f.wa.bsuid, 'CANCEL REPORT');
  await watcher.runOnce(afterWindow());
  assert.equal(await nearbyAlerts(f.neighbour.user), 0);
});

test('a report without a location: no alert, not on the map', async () => {
  const f = await setup({ withLocation: false });
  await say(f.wa.bsuid, 'REPORT suspicious car');
  await watcher.runOnce(afterWindow());
  assert.equal(await nearbyAlerts(f.neighbour.user), 0);
  const map = await h.api().get('/api/incidents/nearby?lat=-1.1016&lng=37.0144').set(f.neighbour.auth);
  assert.equal(map.body.length, 0);
  const row = await Incident.findOne({}).lean();
  assert.equal(row.locationSource, 'none');
});

test('admins see source, media links, the transcript and status, without internal ids', async () => {
  const f = await setup();
  await say(f.wa.bsuid, 'REPORT theft');
  const incident = await Incident.findOne({}).lean();
  await Incident.updateOne({ _id: incident._id }, { $set: {
    transcript: 'machine words', transcriptStatus: 'done',
    media: [
      { kind: 'image', sourceKey: 'a:0', status: 'stored', publicId: 'a'.repeat(32), fileId: new h.mongoose.Types.ObjectId(), contentType: 'image/jpeg', size: 10 },
      { kind: 'audio', sourceKey: 'b:0', status: 'deleted', deletedReason: 'retention', transcriptStatus: 'done' },
      { kind: 'image', sourceKey: 'c:0', status: 'processing' },
    ],
  } });
  const admin = await h.createUser({ role: 'admin' });
  const res = await h.api().get('/api/admin/incidents').set(admin.auth);
  const row = res.body.data.find((i) => String(i._id) === String(incident._id));
  assert.equal(row.source, 'whatsapp');
  assert.equal(row.isVerified, false);
  assert.equal(row.transcript, 'machine words');
  assert.equal(row.media.length, 2, 'files still being checked are not listed');
  assert.equal(row.media[0].url, `api/media/${'a'.repeat(32)}`);
  assert.equal(row.media[1].url, null);
  assert.equal(row.media[1].deletedReason, 'retention');
  assert.equal(JSON.stringify(row).includes('fileId'), false);
  assert.equal(row.reporterIdentityId, undefined);
});
