// Sprint 6: photos on a WhatsApp report: real-type checks, caps, storage, and hidden from the public
// map until an admin verifies the report.
const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { startHarness, twilioInbound } = require('./helpers/harness');
const fixtures = require('./helpers/media');
const config = require('../config/incidentIntake');

let h;
let Identity;
let Incident;
let User;
let WhatsAppMessage;
let incidentMedia;
before(async () => {
  h = await startHarness();
  Identity = h.mongoose.model('WhatsAppIdentity');
  Incident = h.mongoose.model('Incident');
  User = h.mongoose.model('User');
  WhatsAppMessage = h.mongoose.model('WhatsAppMessage');
  incidentMedia = require('../services/incidentMedia');
});
after(async () => { await h.stop(); });
beforeEach(async () => { await h.reset(); });

const waitFor = async (fn, ms = 5000) => {
  const end = Date.now() + ms;
  while (Date.now() < end) { if (await fn()) return; await new Promise((r) => setTimeout(r, 20)); }
  throw new Error('timed out waiting');
};
let n = 0;
async function say(bsuid, body, extra = {}, sid) {
  n += 1;
  const messageSid = sid || `SMph${n}`;
  await h.twilioMessage(twilioInbound({ sid: messageSid, from: bsuid, bsuid, body, ...extra }));
  await h.settle();
  return WhatsAppMessage.findOne({ replyToProviderId: messageSid }).lean();
}
const mediaUrl = () => `https://api.twilio.com/2010-04-01/Accounts/ACtest/Messages/MM${++n}/Media/ME${n}`;
function photo(bytes, contentType = 'image/jpeg') {
  const url = mediaUrl();
  h.http.control.media.set(url, { bytes, contentType });
  return { NumMedia: '1', MediaUrl0: url, MediaContentType0: contentType };
}
const toStudent = (s) => h.http.calls.filter((c) => c.to === `whatsapp:${s.wa.bsuid}`).map((c) => c.body);
const lastToStudent = async (s, pattern) => {
  await waitFor(() => toStudent(s).some((b) => pattern.test(b)));
  return toStudent(s).find((b) => pattern.test(b));
};

async function student() {
  const s = await h.createUser({ firstName: 'Amina', lastName: 'Test' });
  const wa = await Identity.create({ provider: 'twilio', bsuid: `KE.amina${++n}`, userId: s.user._id, optIn: { status: 'opted_in' }, lastInboundAt: new Date() });
  await User.updateOne({ _id: s.user._id }, { $set: { lastKnownLocation: { type: 'Point', coordinates: [37.0144, -1.1016] }, lastKnownLocationAt: new Date() } });
  return { ...s, wa };
}
const media = async () => (await Incident.findOne({}).select('+media').lean()).media || [];

test('a photo sent after REPORT is downloaded with the Twilio credentials, checked and stored', async () => {
  const s = await student();
  await say(s.wa.bsuid, 'REPORT theft bag taken');
  await say(s.wa.bsuid, '', photo(fixtures.jpeg(3000)));
  const msg = await lastToStudent(s, /Photo added to your report/);
  assert.match(msg, /For an emergency, send SOS or call 999\./);
  const [item] = await media();
  assert.equal(item.status, 'stored');
  assert.equal(item.kind, 'image');
  assert.equal(item.contentType, 'image/jpeg');
  assert.equal(item.size, 3000);
  assert.match(item.publicId, /^[0-9a-f]{32}$/);
  const download = h.http.calls.find((c) => c.provider === 'twilio-media');
  assert.deepEqual(download.auth, { username: 'ACtest', password: 'test-twilio-auth-token' });
});

test('magic bytes: a renamed non-image sent as image/jpeg is refused and nothing is stored', async () => {
  const s = await student();
  await say(s.wa.bsuid, 'REPORT something');
  await say(s.wa.bsuid, '', photo(fixtures.notAnImage(), 'image/jpeg'));
  await lastToStudent(s, /was not a JPEG, PNG or GIF photo/);
  assert.deepEqual(await media(), []);
  assert.equal(await incidentMedia.totalBytes(), 0);
});

test('a photo over 5 MB is refused; a 6th photo is refused', async () => {
  const s = await student();
  await say(s.wa.bsuid, 'REPORT something');
  await say(s.wa.bsuid, '', photo(fixtures.jpeg(config.PHOTO.maxBytes + 10)));
  await lastToStudent(s, /larger than 5 MB/);
  assert.deepEqual(await media(), []);

  for (let i = 0; i < config.PHOTO.perReport; i += 1) await say(s.wa.bsuid, '', photo(fixtures.png(500)));
  await waitFor(async () => (await media()).filter((m) => m.status === 'stored').length === config.PHOTO.perReport);
  await say(s.wa.bsuid, '', photo(fixtures.jpeg(500)));
  await lastToStudent(s, /already has 5 photos/);
  assert.equal((await media()).length, config.PHOTO.perReport);
});

test('when report storage is full a file is refused', async () => {
  const original = config.TOTAL_MEDIA_BYTES;
  config.TOTAL_MEDIA_BYTES = 1000;
  try {
    const s = await student();
    await say(s.wa.bsuid, 'REPORT something');
    await say(s.wa.bsuid, '', photo(fixtures.jpeg(2000)));
    await lastToStudent(s, /storage is full/);
    assert.deepEqual(await media(), []);
  } finally {
    config.TOTAL_MEDIA_BYTES = original;
  }
});

test('a photo with no report open is not downloaded or stored', async () => {
  const s = await student();
  const reply = await say(s.wa.bsuid, '', photo(fixtures.jpeg()));
  assert.match(reply.bodySummary, /This was not saved/);
  assert.equal(h.http.calls.filter((c) => c.provider === 'twilio-media').length, 0);
  assert.equal(await Incident.countDocuments({}), 0);
});

test('REPORT as a photo caption creates the report and adds the photo; a retried webhook adds it once', async () => {
  const s = await student();
  const fields = photo(fixtures.jpeg());
  const reply = await say(s.wa.bsuid, 'REPORT vandalism broken light', fields, 'SMcap');
  assert.match(reply.bodySummary, /Report saved \(vandalism, unverified\)/);
  await lastToStudent(s, /Photo added/);
  await h.twilioMessage(twilioInbound({ sid: 'SMcap', from: s.wa.bsuid, bsuid: s.wa.bsuid, body: 'REPORT vandalism broken light', ...fields }));
  await h.settle();
  await new Promise((r) => setTimeout(r, 200));
  assert.equal((await media()).length, 1);
  assert.equal(await Incident.countDocuments({}), 1);
});

test('photos stay off the public map until an admin verifies the report', async () => {
  const s = await student();
  await say(s.wa.bsuid, 'REPORT theft');
  await say(s.wa.bsuid, '', photo(fixtures.jpeg()));
  await lastToStudent(s, /Photo added/);
  const [item] = await media();
  const viewer = await h.createUser({ firstName: 'Eve' });
  const nearby = () => h.api().get('/api/incidents/nearby?lat=-1.1016&lng=37.0144').set(viewer.auth);

  let map = await nearby();
  assert.equal(map.body.length, 1, 'the report is on the map');
  assert.deepEqual(map.body[0].images, [], 'but without its photo');
  assert.equal((await h.api().get(`/api/media/${item.publicId}`).set(viewer.auth)).status, 403);

  const admin = await h.createUser({ role: 'admin' });
  await h.api().put(`/api/admin/incidents/${map.body[0]._id}`).set(admin.auth).send({ isVerified: true });
  require('../services/memoryCache').delPrefix('incidents:nearby:');
  map = await nearby();
  assert.deepEqual(map.body[0].images, [`api/media/${item.publicId}`]);
  assert.equal((await h.api().get(`/api/media/${item.publicId}`)).status, 200, 'now public');
});

test('Meta media is fetched by id through the Graph API with the access token', async () => {
  const whatsappMedia = require('../services/whatsappMedia');
  h.http.control.media.set('9876543210', { bytes: fixtures.jpeg(1200), contentType: 'image/jpeg' });
  const buf = await whatsappMedia.download({ provider: 'meta', id: '9876543210' }, config.PHOTO.maxBytes);
  assert.equal(buf.length, 1200);
  assert.ok(h.http.calls.some((c) => c.provider === 'meta-media-url'));
  await assert.rejects(whatsappMedia.download({ provider: 'twilio', url: 'https://evil.example.com/x' }, 100), (e) => e.reason === 'download_failed');
});
