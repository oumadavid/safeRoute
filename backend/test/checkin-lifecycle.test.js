// The check-in lifecycle through the web API and the watcher: WhatsApp contacts hear started,
// arrived, cancelled, not arrived (with SMS and email as before) and arrived late, each once.
const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { startHarness } = require('./helpers/harness');

let h;
let Checkin;
let Contact;
let Identity;
let Note;
let watcher;
let lifecycle;
const emails = [];
before(async () => {
  h = await startHarness();
  Checkin = h.mongoose.model('Checkin');
  Contact = h.mongoose.model('Contact');
  Identity = h.mongoose.model('WhatsAppIdentity');
  Note = h.mongoose.model('CheckinNotification');
  watcher = require('../services/checkinWatcher');
  lifecycle = require('../services/checkinLifecycle');
  require('../services/emailService').sendCheckinExpiredAlert = async (to) => { emails.push(to); };
});
after(async () => { await h.stop(); });
beforeEach(async () => { await h.reset(); emails.length = 0; });

const HOUR = 3600000;
const wa = () => h.http.calls.filter((c) => c.provider === 'twilio');
const sms = () => h.http.calls.filter((c) => c.provider === 'sms');
const waitFor = async (fn, ms = 4000) => {
  const end = Date.now() + ms;
  while (Date.now() < end) { if (await fn()) return; await new Promise((r) => setTimeout(r, 20)); }
  throw new Error('timed out waiting');
};
const settled = () => waitFor(async () => (await Note.countDocuments({ status: 'pending' })) === 0);
/** Wait until `event` has a resolved row for each of the check-in's contacts (sent in the background). */
const settledEvent = async (event, n = 2) => {
  await waitFor(async () => (await Note.countDocuments({ event })) >= n);
  await settled();
};

/** A student with Mum (linked on WhatsApp, opted in, window open) and Dad (SMS only). */
async function family({ studentLinked = false } = {}) {
  const student = await h.createUser({ firstName: 'Amina', lastName: 'Test' });
  const mumId = await Identity.create({ provider: 'twilio', bsuid: `KE.mum${Date.now()}`, optIn: { status: 'opted_in' }, lastInboundAt: new Date() });
  const mum = await Contact.create({ userId: String(student.user._id), name: 'Mum', phone: '+254722000001', email: 'mum@example.test', whatsAppIdentityId: mumId._id });
  const dad = await Contact.create({ userId: String(student.user._id), name: 'Dad', phone: '+254722000002' });
  let studentIdentity = null;
  if (studentLinked) {
    studentIdentity = await Identity.create({ provider: 'twilio', bsuid: `KE.stu${Date.now()}`, userId: student.user._id, optIn: { status: 'opted_in' }, lastInboundAt: new Date() });
  }
  return { ...student, mum, dad, mumIdentity: mumId, studentIdentity };
}

async function startWeb(f, body = {}) {
  const res = await h.api().post('/api/checkins/start').set(f.auth)
    .send({ location: 'Hostel', duration: 20, contactsNotified: [f.mum._id, f.dad._id], ...body });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  await settledEvent('started');
  return res.body;
}

async function expire(checkinId) {
  await Checkin.updateOne({ _id: checkinId }, { $set: { endTime: new Date(Date.now() - 1000) } });
  await watcher.runOnce();
  await settledEvent('not_arrived');
}

test('a web check-in tells the WhatsApp contact it started; SMS contacts hear nothing yet', async () => {
  const f = await family();
  const checkin = await startWeb(f);
  assert.equal(checkin.source, 'web');
  assert.equal(wa().length, 1);
  assert.equal(wa()[0].to, `whatsapp:${f.mumIdentity.bsuid}`);
  assert.match(wa()[0].body, /Amina Test started walking to Hostel/);
  assert.equal(sms().length, 0);
  const notes = await Note.find().lean();
  assert.deepEqual(notes.map((n) => [n.event, n.status]).sort(), [['started', 'refused'], ['started', 'sent']]);
  assert.equal(notes.find((n) => n.status === 'refused').reason, 'not_linked');
});

test('the web app gets each contact\'s WhatsApp status with the check-in', async () => {
  const f = await family();
  const checkin = await startWeb(f);
  const res = await h.api().get('/api/checkins/active').set(f.auth);
  const notes = res.body.whatsappNotifications;
  assert.equal(notes.length, 2);
  const mum = notes.find((x) => x.contactId === String(f.mum._id));
  const dad = notes.find((x) => x.contactId === String(f.dad._id));
  assert.deepEqual([mum.event, mum.status], ['started', 'sent']);
  assert.deepEqual([dad.event, dad.status, dad.reason], ['started', 'refused', 'not_linked']);
  const history = await h.api().get('/api/checkins').set(f.auth);
  assert.equal(history.body[0].whatsappNotifications.length, 2);
  assert.equal(String(history.body[0]._id), String(checkin._id));
});

test('the student is told in chat when a contact cannot be reached on WhatsApp', async () => {
  const f = await family({ studentLinked: true });
  await startWeb(f);
  await waitFor(() => wa().length >= 2);
  const toStudent = wa().filter((c) => c.to === `whatsapp:${f.studentIdentity.bsuid}`);
  assert.equal(toStudent.length, 1);
  assert.match(toStudent[0].body, /could not tell Dad on WhatsApp that you started walking/);
});

test('arriving tells the WhatsApp contact once', async () => {
  const f = await family();
  const checkin = await startWeb(f);
  const res = await h.api().post(`/api/checkins/${checkin._id}/complete`).set(f.auth);
  assert.equal(res.status, 200);
  assert.equal(res.body.endReason, 'arrived');
  await settledEvent('arrived');
  assert.equal(wa().filter((c) => /arrived safely at Hostel/.test(c.body)).length, 1);
  assert.equal((await h.api().post(`/api/checkins/${checkin._id}/complete`).set(f.auth)).status, 409);
  await settled();
  assert.equal(wa().filter((c) => /arrived safely/.test(c.body)).length, 1, 'no second arrival message');
});

test('at expiry the WhatsApp contact gets the alert AND the SMS; every contact gets SMS/email as before', async () => {
  const f = await family();
  const checkin = await startWeb(f);
  await Promise.all([expire(checkin._id), expire(checkin._id)]);
  await waitFor(() => sms().length >= 2);
  assert.deepEqual(sms().map((c) => c.to).sort(), ['+254722000001', '+254722000002']);
  assert.deepEqual(emails, ['mum@example.test']);
  const alerts = wa().filter((c) => /has not arrived at Hostel/.test(c.body));
  assert.equal(alerts.length, 1, 'one WhatsApp alert despite overlapping runs');
  assert.equal(alerts[0].to, `whatsapp:${f.mumIdentity.bsuid}`);
});

test('SMS and email go out even if the WhatsApp alert could not be claimed', async () => {
  const f = await family();
  const checkin = await startWeb(f);
  // Simulate a crash after claiming: the not_arrived row already exists and is stuck pending.
  await Note.create({ checkinId: checkin._id, contactId: f.mum._id, userId: String(f.user._id), event: 'not_arrived', status: 'pending' });
  await Checkin.updateOne({ _id: checkin._id }, { $set: { endTime: new Date(Date.now() - 1000) } });
  await watcher.runOnce();
  await waitFor(() => sms().length >= 2);
  assert.equal(sms().length, 2);
  assert.deepEqual(emails, ['mum@example.test']);
  assert.equal(wa().filter((c) => /has not arrived/.test(c.body)).length, 0, 'the stuck claim is not re-sent');
});

test('late arrival within 24 hours resolves it: "arrived (late)" once, and the alert is never re-sent', async () => {
  const f = await family();
  const checkin = await startWeb(f);
  await expire(checkin._id);
  const alertsBefore = wa().filter((c) => /has not arrived/.test(c.body)).length;

  const res = await h.api().post(`/api/checkins/${checkin._id}/complete`).set(f.auth);
  assert.equal(res.status, 200);
  assert.equal(res.body.status, 'completed');
  assert.equal(res.body.endReason, 'arrived_late');
  await settledEvent('arrived_late');
  const late = wa().filter((c) => /has now arrived safely at Hostel, after their check-in time/.test(c.body));
  assert.equal(late.length, 1);
  assert.equal(late[0].to, `whatsapp:${f.mumIdentity.bsuid}`);

  assert.equal((await h.api().post(`/api/checkins/${checkin._id}/complete`).set(f.auth)).status, 409);
  await settled();
  assert.equal(wa().filter((c) => /after their check-in time/.test(c.body)).length, 1, 'arrived late is sent once');
  assert.equal(wa().filter((c) => /has not arrived/.test(c.body)).length, alertsBefore, 'the original alert is not re-sent');
  assert.equal(await Note.countDocuments({ event: 'arrived_late', contactId: f.mum._id }), 1);
});

test('a check-in that expired more than 24 hours ago cannot be completed', async () => {
  const f = await family();
  const checkin = await startWeb(f);
  await expire(checkin._id);
  await Checkin.updateOne({ _id: checkin._id }, { $set: { expiredAt: new Date(Date.now() - 25 * HOUR) } });
  const before = wa().length;
  const res = await h.api().post(`/api/checkins/${checkin._id}/complete`).set(f.auth);
  assert.equal(res.status, 409);
  assert.equal(res.body.code, 'too_old');
  await new Promise((r) => setTimeout(r, 100));
  assert.equal(wa().length, before);
  assert.equal((await Checkin.findById(checkin._id)).status, 'expired');
});

test('cancelling tells the WhatsApp contact it was cancelled; an ended check-in cannot be cancelled', async () => {
  const f = await family();
  const checkin = await startWeb(f);
  const res = await h.api().post(`/api/checkins/${checkin._id}/cancel`).set(f.auth);
  assert.equal(res.status, 200);
  assert.equal(res.body.endReason, 'cancelled');
  await settledEvent('cancelled');
  assert.equal(wa().filter((c) => /cancelled their walk to Hostel/.test(c.body)).length, 1);
  assert.equal((await h.api().post(`/api/checkins/${checkin._id}/cancel`).set(f.auth)).status, 409);
});

test('extend: 5 to 60 minutes, never past 240 in total, only while active', async () => {
  const f = await family();
  const checkin = await startWeb(f, { duration: 200 });
  const ext = (m) => h.api().post(`/api/checkins/${checkin._id}/extend`).set(f.auth).send({ extraDuration: m });
  assert.equal((await ext(4)).status, 400);
  assert.equal((await ext(61)).status, 400);
  const ok = await ext(30);
  assert.equal(ok.status, 200);
  const minutes = (new Date(ok.body.endTime) - new Date(ok.body.startTime)) / 60000;
  assert.ok(minutes > 229 && minutes <= 230.1);
  const tooLong = await ext(15);
  assert.equal(tooLong.status, 400);
  assert.equal(tooLong.body.code, 'too_long');
  await h.api().post(`/api/checkins/${checkin._id}/complete`).set(f.auth);
  assert.equal((await ext(10)).status, 409);
});

test('someone else cannot complete, cancel or extend a check-in', async () => {
  const f = await family();
  const checkin = await startWeb(f);
  const other = await h.createUser();
  for (const action of ['complete', 'cancel', 'extend']) {
    assert.equal((await h.api().post(`/api/checkins/${checkin._id}/${action}`).set(other.auth).send({})).status, 404);
  }
  assert.equal((await Checkin.findById(checkin._id)).status, 'active');
});

test('starting with someone else\'s contact, or outside 5–240 minutes, is refused', async () => {
  const f = await family();
  const stranger = await h.createUser();
  const theirs = await Contact.create({ userId: String(stranger.user._id), name: 'X', phone: '+254700000000' });
  const bad = await h.api().post('/api/checkins/start').set(f.auth).send({ duration: 20, contactsNotified: [theirs._id] });
  assert.equal(bad.status, 400);
  for (const duration of [4, 241]) {
    assert.equal((await h.api().post('/api/checkins/start').set(f.auth).send({ duration, contactsNotified: [f.mum._id] })).status, 400);
  }
  assert.equal(wa().length, 0);
  assert.ok(lifecycle.LATE_ARRIVAL_GRACE_MS === 24 * HOUR);
});
