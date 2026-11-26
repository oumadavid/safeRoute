// What a contact reply does: handled (missed check-in) vs contact reached (SOS, which stays open),
// who is told, and the security number.
const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { startHarness, twilioInbound } = require('./helpers/harness');

let h;
let Checkin;
let Contact;
let Identity;
let Note;
let SosNote;
let Response;
let Incident;
let Notification;
let WhatsAppMessage;
let watcher;
let effects;
before(async () => {
  h = await startHarness();
  Checkin = h.mongoose.model('Checkin');
  Contact = h.mongoose.model('Contact');
  Identity = h.mongoose.model('WhatsAppIdentity');
  Note = h.mongoose.model('CheckinNotification');
  SosNote = h.mongoose.model('SosNotification');
  Response = h.mongoose.model('ContactResponse');
  Incident = h.mongoose.model('EmergencyIncident');
  Notification = h.mongoose.model('Notification');
  WhatsAppMessage = h.mongoose.model('WhatsAppMessage');
  watcher = require('../services/checkinWatcher');
  effects = require('../services/contactReplyEffects');
  require('../services/emailService').sendCheckinExpiredAlert = async () => {};
});
after(async () => { await h.stop(); });
beforeEach(async () => { await h.reset(); delete process.env.CAMPUS_SECURITY_PHONE; });

const waitFor = async (fn, ms = 5000) => {
  const end = Date.now() + ms;
  while (Date.now() < end) { if (await fn()) return; await new Promise((r) => setTimeout(r, 20)); }
  throw new Error('timed out waiting');
};
const quiet = () => waitFor(async () => (await Note.countDocuments({ status: 'pending' })) === 0
  && (await SosNote.countDocuments({ status: 'pending' })) === 0
  && (await WhatsAppMessage.countDocuments({ status: 'pending' })) === 0);

let n = 0;
async function say(bsuid, body) {
  n += 1;
  const sid = `SMfx${n}`;
  await h.twilioMessage(twilioInbound({ sid, from: bsuid, bsuid, body }));
  await h.settle();
  return WhatsAppMessage.findOne({ replyToProviderId: sid }).lean();
}
const person = async (tag, extra = {}) => Identity.create({ provider: 'twilio', bsuid: `KE.${tag}${++n}`, optIn: { status: 'opted_in' }, lastInboundAt: new Date(), ...extra });
const to = (identity) => h.http.calls.filter((c) => c.to === `whatsapp:${identity.bsuid}`);

/** Amina (linked on WhatsApp), Mum and Dad (both linked contacts), and an admin. */
async function family() {
  const student = await h.createUser({ firstName: 'Amina', lastName: 'Test' });
  const aminaWa = await person('amina', { userId: student.user._id });
  const mumWa = await person('mum');
  const dadWa = await person('dad');
  const mum = await Contact.create({ userId: String(student.user._id), name: 'Mum', phone: '+254722000001', whatsAppIdentityId: mumWa._id });
  const dad = await Contact.create({ userId: String(student.user._id), name: 'Dad', phone: '+254722000002', whatsAppIdentityId: dadWa._id });
  const admin = await h.createUser({ role: 'admin', firstName: 'Admin' });
  return { ...student, aminaWa, mumWa, dadWa, mum, dad, admin };
}

async function missed(f) {
  const res = await h.api().post('/api/checkins/start').set(f.auth).send({ location: 'Hostel', duration: 10, contactsNotified: [f.mum._id, f.dad._id] });
  await waitFor(async () => (await Note.countDocuments({ checkinId: res.body._id, event: 'started' })) === 2);
  await Checkin.updateOne({ _id: res.body._id }, { $set: { endTime: new Date(Date.now() - 1000) } });
  await watcher.runOnce();
  await waitFor(async () => (await Note.countDocuments({ checkinId: res.body._id, event: 'not_arrived', status: 'sent' })) === 2);
  await quiet();
  h.http.calls.length = 0;
  return res.body._id;
}

async function sos(f) {
  const res = await h.api().post('/api/emergency/sos').set(f.auth).send({ additionalInfo: 'x' });
  await waitFor(async () => (await SosNote.countDocuments({ event: 'sos', status: 'sent' })) === 2);
  await quiet();
  h.http.calls.length = 0;
  return res.body.incident._id;
}

const inboxFor = (userId) => Notification.find({ userId, type: 'contact_reply' }).lean();

test('ON MY WAY: saved on the check-in, the student is told (inbox and WhatsApp), nothing else changes', async () => {
  const f = await family();
  const checkinId = await missed(f);
  await say(f.mumWa.bsuid, 'ON MY WAY');
  await waitFor(async () => (await inboxFor(f.user._id)).length === 1);
  const checkin = await Checkin.findById(checkinId).lean();
  assert.equal(checkin.latestResponse.response, 'on_my_way');
  assert.equal(checkin.latestResponse.contactName, 'Mum');
  assert.equal(checkin.handledAt, undefined);
  assert.match((await inboxFor(f.user._id))[0].message, /Mum is on their way to you \(your missed check-in\)/);
  await waitFor(() => to(f.aminaWa).length === 1);
  assert.equal(to(f.dadWa).length, 0, 'other contacts are not told about ON MY WAY');
});

test('REACHED on a missed check-in marks it handled, not resolved; Dad hears it attributed to Mum', async () => {
  const f = await family();
  const checkinId = await missed(f);
  await say(f.mumWa.bsuid, 'REACHED');
  await waitFor(() => to(f.dadWa).length === 1);
  const checkin = await Checkin.findById(checkinId).lean();
  assert.ok(checkin.handledAt instanceof Date);
  assert.equal(checkin.handledByName, 'Mum');
  assert.equal(checkin.status, 'expired', 'handled is not resolved');
  assert.equal(effects.isResolved('checkin', checkin), false);
  assert.equal(to(f.dadWa)[0].body, 'PLACEHOLDER: Mum says they have reached Amina Test.');
  assert.doesNotMatch(to(f.dadWa)[0].body, /safe/i, 'never a claim that the student is safe');
  assert.equal(to(f.mumWa).filter((c) => /says they have reached/.test(c.body)).length, 0, 'Mum is not told about herself');

  // The student can still resolve it by arriving (late).
  const res = await h.api().post(`/api/checkins/${checkinId}/complete`).set(f.auth);
  assert.equal(res.body.endReason, 'arrived_late');
  assert.equal(effects.isResolved('checkin', await Checkin.findById(checkinId).lean()), true);
});

test('two REACHED replies at the same time: handled once by the first, both recorded', async () => {
  const f = await family();
  const checkinId = await missed(f);
  await Promise.all([say(f.mumWa.bsuid, 'REACHED'), say(f.dadWa.bsuid, 'REACHED')]);
  const checkin = await Checkin.findById(checkinId).lean();
  const rows = await Response.find({ response: 'reached' }).sort({ at: 1 }).lean();
  assert.equal(rows.length, 2, 'the second REACHED is still recorded');
  assert.ok(['Mum', 'Dad'].includes(checkin.handledByName));
  assert.equal(await Checkin.countDocuments({ _id: checkinId, handledAt: { $exists: true } }), 1);
  await quiet();
  const told = await Note.countDocuments({ checkinId, event: 'contact_reached' });
  assert.ok(told <= 1, 'the other contact is told at most once');
});

test('REACHED on an SOS records "contact reached"; the SOS stays open; student and admins are told', async () => {
  const f = await family();
  const incidentId = await sos(f);
  await say(f.mumWa.bsuid, 'REACHED');
  const incident = await Incident.findById(incidentId).lean();
  assert.equal(incident.status, 'active', 'a contact cannot resolve an SOS');
  assert.equal(incident.resolvedAt, undefined);
  assert.ok(incident.contactReachedAt instanceof Date);
  assert.equal(incident.contactReachedByName, 'Mum');
  assert.deepEqual(incident.respondedBy.map((r) => [r.contactName, r.response]), [['Mum', 'reached']]);
  assert.equal(effects.isResolved('sos', incident), false);
  await waitFor(async () => (await inboxFor(f.admin.user._id)).length === 1);
  assert.match((await inboxFor(f.admin.user._id))[0].message, /stays open until Amina Test confirms they are safe or an admin closes it/);
  await waitFor(async () => (await inboxFor(f.user._id)).length === 1);
  await waitFor(() => to(f.dadWa).length === 1);
  assert.match(to(f.dadWa)[0].body, /Mum says they have reached Amina Test/);
});

test('SECURITY without a configured number gives 999 and 112, never a made-up number; admins are told', async () => {
  const f = await family();
  await sos(f);
  const reply = await say(f.mumWa.bsuid, 'SECURITY');
  assert.match(reply.bodySummary, /campus security number is not set up/);
  assert.match(reply.bodySummary, /999 or 112/);
  const digits = reply.bodySummary.match(/\d+/g);
  assert.deepEqual(digits, ['999', '112'], 'no other number appears');
  await waitFor(async () => (await inboxFor(f.admin.user._id)).length === 1);
  assert.match((await inboxFor(f.admin.user._id))[0].title, /Security requested/);
});

test('SECURITY with CAMPUS_SECURITY_PHONE gives that number', async () => {
  process.env.CAMPUS_SECURITY_PHONE = '+254 700 111 222';
  const f = await family();
  await missed(f);
  const reply = await say(f.mumWa.bsuid, 'CALL SECURITY');
  assert.match(reply.bodySummary, /Campus security: \+254 700 111 222/);
});

test('the contact_reply inbox notification is always on', async () => {
  const f = await family();
  await h.mongoose.model('User').updateOne({ _id: f.user._id }, { $set: {
    'notificationSettings.checkinExpired': false, 'notificationSettings.incidentNearby': false, 'notificationSettings.liveShare': false,
  } });
  await missed(f);
  await say(f.mumWa.bsuid, 'ON MY WAY');
  await waitFor(async () => (await inboxFor(f.user._id)).length === 1);
});
