// Sprint 6: REPORT on WhatsApp, location, CANCEL REPORT with a tombstone, limits, and who can report.
const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { startHarness, twilioInbound } = require('./helpers/harness');
const fixtures = require('./helpers/media');
const config = require('../config/incidentIntake');

let h;
let Identity;
let Incident;
let Tombstone;
let User;
let LiveShare;
let Contact;
let WhatsAppMessage;
let incidentMedia;
before(async () => {
  h = await startHarness();
  Identity = h.mongoose.model('WhatsAppIdentity');
  Incident = h.mongoose.model('Incident');
  Tombstone = h.mongoose.model('ReportTombstone');
  User = h.mongoose.model('User');
  LiveShare = h.mongoose.model('LiveShare');
  Contact = h.mongoose.model('Contact');
  WhatsAppMessage = h.mongoose.model('WhatsAppMessage');
  incidentMedia = require('../services/incidentMedia');
});
after(async () => { await h.stop(); });
beforeEach(async () => { await h.reset(); });

let n = 0;
async function say(bsuid, body, extra = {}, sid) {
  n += 1;
  const messageSid = sid || `SMrep${n}`;
  await h.twilioMessage(twilioInbound({ sid: messageSid, from: bsuid, bsuid, body, ...extra }));
  await h.settle();
  return WhatsAppMessage.findOne({ replyToProviderId: messageSid }).lean();
}
const person = async (tag, extra = {}) => Identity.create({ provider: 'twilio', bsuid: `KE.${tag}${++n}`, optIn: { status: 'opted_in' }, lastInboundAt: new Date(), ...extra });

async function student(extra = {}) {
  const s = await h.createUser({ firstName: 'Amina', lastName: 'Test', phone: '+254700000111' });
  const wa = await person('amina', { userId: s.user._id, ...extra });
  return { ...s, wa };
}
const EMERGENCY = /For an emergency, send SOS or call 999\./;

test('REPORT creates one unverified WhatsApp incident with the full text; the reply has cancel and emergency lines', async () => {
  const s = await student();
  const reply = await say(s.wa.bsuid, 'REPORT theft my bag was taken near gate C');
  const incident = await Incident.findOne({ userId: s.user._id }).lean();
  assert.equal(incident.source, 'whatsapp');
  assert.equal(incident.type, 'theft');
  assert.equal(incident.description, 'theft my bag was taken near gate C');
  assert.equal(incident.descriptionSource, 'text');
  assert.equal(incident.isVerified, false);
  assert.equal(incident.locationSource, 'none');
  assert.equal(incident.location, undefined);
  assert.match(reply.bodySummary, /Report saved \(theft, unverified\)/);
  assert.match(reply.bodySummary, /send a location pin within 10 min/);
  assert.match(reply.bodySummary, /Reply CANCEL REPORT within 5 min/);
  assert.match(reply.bodySummary, EMERGENCY);
});

test('known type words are used; anything else is "other"', async () => {
  const s = await student();
  for (const [text, type] of [['REPORT fire in the lab', 'fire_hazard'], ['report: injured student at the field', 'medical_emergency'], ['REPORT someone shouting', 'other'], ['REPORT break-in at hostel B', 'unauthorized_access']]) {
    await say(s.wa.bsuid, text);
    const latest = await Incident.findOne({ userId: s.user._id }).sort({ createdAt: -1 }).lean();
    assert.equal(latest.type, type, text);
  }
});

test('a recent app location or live share is used; a stale one is not', async () => {
  const s = await student();
  await User.updateOne({ _id: s.user._id }, { $set: { lastKnownLocation: { type: 'Point', coordinates: [37.01, -1.1] }, lastKnownLocationAt: new Date() } });
  await say(s.wa.bsuid, 'REPORT suspicious man at gate');
  let row = await Incident.findOne({}).sort({ createdAt: -1 }).lean();
  assert.equal(row.locationSource, 'app_ping');
  assert.deepEqual(row.location.coordinates, [37.01, -1.1]);

  await User.updateOne({ _id: s.user._id }, { $set: { lastKnownLocationAt: new Date(Date.now() - config.FRESH_LOCATION_MS - 60000) } });
  await LiveShare.create({ userId: s.user._id, token: `tok${n}`, kind: 'walk', status: 'active', expiresAt: new Date(Date.now() + 600000), lastLocation: { lat: -1.2, lng: 37.2, updatedAt: new Date() } });
  await say(s.wa.bsuid, 'REPORT another thing');
  row = await Incident.findOne({}).sort({ createdAt: -1 }).lean();
  assert.equal(row.locationSource, 'live_share');

  await LiveShare.deleteMany({});
  await say(s.wa.bsuid, 'REPORT a third thing');
  row = await Incident.findOne({}).sort({ createdAt: -1 }).lean();
  assert.equal(row.locationSource, 'none', 'stale location is not used');
});

test('a location pin sets the open report location; a pin with no report open is not stored', async () => {
  const s = await student();
  const alone = await say(s.wa.bsuid, '', { Latitude: '-1.1016', Longitude: '37.0144' });
  assert.match(alone.bodySummary, /send REPORT and what happened/);
  assert.equal(await Incident.countDocuments({}), 0);

  await User.updateOne({ _id: s.user._id }, { $set: { lastKnownLocation: { type: 'Point', coordinates: [37.5, -1.5] }, lastKnownLocationAt: new Date() } });
  await say(s.wa.bsuid, 'REPORT lights out on the path');
  const pin = await say(s.wa.bsuid, '', { Latitude: '-1.1016', Longitude: '37.0144' });
  assert.match(pin.bodySummary, /Location added/);
  assert.match(pin.bodySummary, EMERGENCY);
  const row = await Incident.findOne({}).lean();
  assert.equal(row.locationSource, 'whatsapp_pin', 'a pin beats the app location');
  assert.deepEqual(row.location.coordinates, [37.0144, -1.1016]);

  await Incident.updateOne({ _id: row._id }, { $set: { attachUntil: new Date(Date.now() - 1000) } });
  assert.match((await say(s.wa.bsuid, '', { Latitude: '-1.3', Longitude: '37.3' })).bodySummary, /This was not saved/);
});

test('CANCEL REPORT within 5 minutes deletes the text, media and transcript and leaves only a tombstone', async () => {
  const s = await student();
  await say(s.wa.bsuid, 'REPORT theft phone stolen');
  const incident = await Incident.findOne({}).lean();
  const file = await incidentMedia.store(fixtures.jpeg(), { contentType: 'image/jpeg', incidentId: incident._id, kind: 'image' });
  await Incident.updateOne({ _id: incident._id }, { $set: { transcript: 'words', media: [{ kind: 'image', sourceKey: 'x:0', status: 'stored', fileId: file.fileId, publicId: file.publicId }] } });

  const reply = await say(s.wa.bsuid, 'cancel report');
  assert.match(reply.bodySummary, /withdrawn and its details deleted/);
  assert.match(reply.bodySummary, EMERGENCY);
  assert.equal(await Incident.countDocuments({}), 0);
  assert.equal(await incidentMedia.totalBytes(), 0, 'the photo is deleted');
  const tombs = await Tombstone.find({}).lean();
  assert.equal(tombs.length, 1);
  assert.equal(String(tombs[0].reporterIdentityId), String(s.wa._id));
  assert.equal(tombs[0].cancelled, true);
  assert.ok(tombs[0].reportedAt instanceof Date && tombs[0].cancelledAt instanceof Date);
  assert.deepEqual(Object.keys(tombs[0]).sort(), ['__v', '_id', 'cancelled', 'cancelledAt', 'reportedAt', 'reporterIdentityId'], 'nothing else is kept');

  assert.match((await say(s.wa.bsuid, 'CANCEL REPORT')).bodySummary, /no report to withdraw/);
});

test('after 5 minutes CANCEL REPORT is refused and the report stays', async () => {
  const s = await student();
  await say(s.wa.bsuid, 'REPORT vandalism broken window');
  await Incident.updateMany({}, { $set: { cancelUntil: new Date(Date.now() - 1000) } });
  const reply = await say(s.wa.bsuid, 'CANCEL REPORT');
  assert.match(reply.bodySummary, /can no longer be withdrawn here/);
  assert.equal(await Incident.countDocuments({}), 1);
  assert.equal(await Tombstone.countDocuments({}), 0);
});

test('at most 5 reports per hour, cancelled ones included', async () => {
  const s = await student();
  for (let i = 0; i < 3; i += 1) await say(s.wa.bsuid, `REPORT thing ${i}`);
  await say(s.wa.bsuid, 'CANCEL REPORT');
  await say(s.wa.bsuid, 'REPORT thing 4');
  await say(s.wa.bsuid, 'REPORT thing 5');
  assert.equal(await Incident.countDocuments({}), 4);
  const reply = await say(s.wa.bsuid, 'REPORT one too many');
  assert.match(reply.bodySummary, /several reports in the last hour/);
  assert.match(reply.bodySummary, EMERGENCY);
  assert.equal(await Incident.countDocuments({}), 4);
});

test('a retried REPORT webhook creates one report', async () => {
  const s = await student();
  await say(s.wa.bsuid, 'REPORT theft', {}, 'SMsame');
  await h.twilioMessage(twilioInbound({ sid: 'SMsame', from: s.wa.bsuid, bsuid: s.wa.bsuid, body: 'REPORT theft' }));
  await h.settle();
  assert.equal(await Incident.countDocuments({}), 1);
});

test('only a linked, opted-in student can report: contacts and strangers are refused, nothing is created', async () => {
  const stranger = await person('stranger');
  assert.match((await say(stranger.bsuid, 'REPORT something')).bodySummary, /for SafeRoute users who connected/);
  const s = await student({ optIn: { status: 'none' } });
  assert.match((await say(s.wa.bsuid, 'REPORT something')).bodySummary, /send START/);
  const mumWa = await person('mum');
  await Contact.create({ userId: String(s.user._id), name: 'Mum', phone: '+254722000001', whatsAppIdentityId: mumWa._id });
  assert.match((await say(mumWa.bsuid, 'REPORT something')).bodySummary, /for SafeRoute users who connected/);
  assert.equal(await Incident.countDocuments({}), 0);
});

test('SOS on WhatsApp opens an SOS (the confirmations point to it)', async () => {
  const s = await student();
  const reply = await say(s.wa.bsuid, 'SOS');
  assert.match(reply.bodySummary, /We have sent an SOS/);
  assert.equal(await h.mongoose.model('EmergencyIncident').countDocuments({ userId: s.user._id, status: 'active' }), 1);
  await h.settle();
});

test('a chat report exposes the same reporter details as an app report, and never a phone number', async () => {
  const s = await student();
  await say(s.wa.bsuid, 'REPORT theft bag');
  const viewer = await h.createUser({ firstName: 'Eve' });
  const list = await h.api().get('/api/incidents').set(viewer.auth);
  const row = list.body.incidents[0];
  assert.deepEqual(Object.keys(row.userId).sort(), ['_id', 'firstName', 'lastName', 'username'], 'same populate as app reports');
  assert.equal(JSON.stringify(row).includes('+254700000111'), false);
  assert.equal(row.reporterIdentityId, undefined);
  assert.equal(row.reportMessageId, undefined);

  const admin = await h.createUser({ role: 'admin' });
  const adminList = await h.api().get('/api/admin/incidents').set(admin.auth);
  assert.equal(JSON.stringify(adminList.body).includes('+254700000111'), false);
  assert.equal(JSON.stringify(adminList.body).includes(s.wa.bsuid), false, 'no WhatsApp id either');
});
