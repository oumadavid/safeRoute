// Arrival watch from WhatsApp: WALK, ARRIVED, EXTEND, CANCEL, STATUS through the signed webhook.
const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { startHarness, twilioInbound } = require('./helpers/harness');

let h;
let Checkin;
let Contact;
let Identity;
let Note;
let WhatsAppMessage;
let watcher;
before(async () => {
  h = await startHarness();
  Checkin = h.mongoose.model('Checkin');
  Contact = h.mongoose.model('Contact');
  Identity = h.mongoose.model('WhatsAppIdentity');
  Note = h.mongoose.model('CheckinNotification');
  WhatsAppMessage = h.mongoose.model('WhatsAppMessage');
  watcher = require('../services/checkinWatcher');
  require('../services/emailService').sendCheckinExpiredAlert = async () => {};
});
after(async () => { await h.stop(); });
beforeEach(async () => { await h.reset(); });

const waitFor = async (fn, ms = 4000) => {
  const end = Date.now() + ms;
  while (Date.now() < end) { if (await fn()) return; await new Promise((r) => setTimeout(r, 20)); }
  throw new Error('timed out waiting');
};
const toMum = (f) => h.http.calls.filter((c) => c.to === `whatsapp:${f.mumBsuid}`);

let n = 0;
/** Send `body` from `bsuid` through the webhook and return the reply text (or the refused row). */
async function say(bsuid, body, { sid } = {}) {
  n += 1;
  const messageSid = sid || `SMwalk${n}`;
  const res = await h.twilioMessage(twilioInbound({ sid: messageSid, from: bsuid, bsuid, body }));
  assert.equal(res.status, 200);
  await h.settle();
  return WhatsAppMessage.findOne({ replyToProviderId: messageSid }).lean();
}

/** Amina (WhatsApp linked), Mum (linked, opted in, has messaged recently), Dad (SMS only). */
async function family() {
  const student = await h.createUser({ firstName: 'Amina', lastName: 'Test' });
  const studentBsuid = `KE.stu${++n}`;
  const mumBsuid = `KE.mum${n}`;
  await Identity.create({ provider: 'twilio', bsuid: studentBsuid, userId: student.user._id, optIn: { status: 'opted_in' }, lastInboundAt: new Date() });
  const mumIdentity = await Identity.create({ provider: 'twilio', bsuid: mumBsuid, optIn: { status: 'opted_in' }, lastInboundAt: new Date() });
  const mum = await Contact.create({ userId: String(student.user._id), name: 'Mum', relationship: 'mother', phone: '+254722000001', whatsAppIdentityId: mumIdentity._id });
  const dad = await Contact.create({ userId: String(student.user._id), name: 'Dad', phone: '+254722000002' });
  return { ...student, studentBsuid, mumBsuid, mum, dad };
}
const active = (f) => Checkin.findOne({ userId: String(f.user._id), status: 'active' }).lean();
const settledEvent = (event, count = 1) => waitFor(async () =>
  (await Note.countDocuments({ event })) >= count && (await Note.countDocuments({ status: 'pending' })) === 0);

test('"Walking to hostel, tell Mum, 20 min" starts a watch the web app shows, and Mum is told', async () => {
  const f = await family();
  const reply = await say(f.studentBsuid, 'Walking to hostel, tell Mum, 20 min');
  assert.equal(reply.status, 'sent');
  assert.match(reply.bodySummary, /Walk to hostel started/);
  assert.match(reply.bodySummary, /Mum: on WhatsApp/);
  const checkin = await active(f);
  assert.equal(checkin.source, 'whatsapp');
  assert.equal(checkin.destination, 'hostel');
  assert.equal(checkin.duration, 20);
  assert.deepEqual(checkin.contactsNotified.map(String), [String(f.mum._id)]);
  await settledEvent('started');
  assert.match(toMum(f)[0].body, /Amina Test started walking to hostel/);

  const web = await h.api().get('/api/checkins/active').set(f.auth);
  assert.equal(web.status, 200);
  assert.equal(String(web.body._id), String(checkin._id));
  assert.equal(web.body.source, 'whatsapp');
});

test('WALK says how each contact will hear: WhatsApp, or SMS if the student does not arrive', async () => {
  const f = await family();
  const reply = await say(f.studentBsuid, 'WALK 30 to library tell Mum, Dad');
  assert.match(reply.bodySummary, /Mum: on WhatsApp/);
  assert.match(reply.bodySummary, /Dad: not on WhatsApp, SMS if you do not arrive/);
});

test('WALK without "tell", with an unknown name, or outside 5–240 minutes starts nothing', async () => {
  const f = await family();
  const cases = [
    ['WALK 20 to hostel', /Who should know\? .*Your contacts: Mum, Dad/],
    ['WALK 20 to hostel tell Grandma', /could not tell who "Grandma" is/],
    ['WALK 300 to hostel tell Mum', /5 to 240 minutes/],
    ['WALK to hostel tell Mum', /To start a walk: WALK 20/],
  ];
  for (const [text, expected] of cases) {
    assert.match((await say(f.studentBsuid, text)).bodySummary, expected, text);
  }
  assert.equal(await Checkin.countDocuments(), 0);
});

test('"tell mother" or "tell mum" find the contact by relationship', async () => {
  const f = await family();
  await Contact.updateOne({ _id: f.mum._id }, { $set: { name: 'Wanjiru' } });
  await say(f.studentBsuid, 'WALK 20 to hostel tell mum');
  assert.deepEqual((await active(f)).contactsNotified.map(String), [String(f.mum._id)]);
});

test('ARRIVED completes the watch and Mum is told', async () => {
  const f = await family();
  await say(f.studentBsuid, 'WALK 20 to hostel tell Mum');
  const reply = await say(f.studentBsuid, 'ARRIVED');
  assert.match(reply.bodySummary, /Glad you arrived at hostel/);
  const done = await Checkin.findOne({ userId: String(f.user._id) }).lean();
  assert.equal(done.status, 'completed');
  assert.equal(done.endReason, 'arrived');
  await settledEvent('arrived');
  assert.equal(toMum(f).filter((c) => /arrived safely at hostel/.test(c.body)).length, 1);
});

test('a contact sending ARRIVED, CANCEL, EXTEND or WALK changes nothing', async () => {
  const f = await family();
  await say(f.studentBsuid, 'WALK 20 to hostel tell Mum');
  const before = await active(f);
  for (const text of ['ARRIVED', 'CANCEL', 'EXTEND 30', 'WALK 20 to hostel tell Mum']) {
    const reply = await say(f.mumBsuid, text);
    assert.match(reply.bodySummary, /Connect this WhatsApp to your SafeRoute account first/, text);
  }
  const after = await active(f);
  assert.equal(String(after._id), String(before._id));
  assert.equal(after.status, 'active');
  assert.equal(String(after.endTime), String(before.endTime));
  assert.equal(await Checkin.countDocuments(), 1);
});

test('an unlinked sender cannot start a watch; an opted-out student cannot either', async () => {
  const f = await family();
  assert.match((await say('KE.stranger', 'WALK 20 to hostel tell Mum')).bodySummary, /Connect this WhatsApp/);
  await Identity.updateOne({ bsuid: f.studentBsuid }, { $set: { 'optIn.status': 'opted_out' } });
  const reply = await say(f.studentBsuid, 'WALK 20 to hostel tell Mum');
  assert.equal(reply.status, 'refused');
  assert.equal(await Checkin.countDocuments(), 0);
});

test('EXTEND adds time within the limits; CANCEL ends it and Mum is told', async () => {
  const f = await family();
  await say(f.studentBsuid, 'WALK 20 to hostel tell Mum');
  const before = await active(f);
  assert.match((await say(f.studentBsuid, 'EXTEND 30')).bodySummary, /Extended\. Arrive by/);
  const after = await active(f);
  assert.equal(new Date(after.endTime) - new Date(before.endTime), 30 * 60000);
  assert.match((await say(f.studentBsuid, 'EXTEND 90')).bodySummary, /5 to 60 minutes/);

  assert.match((await say(f.studentBsuid, 'CANCEL')).bodySummary, /Walk to hostel cancelled/);
  assert.equal((await Checkin.findById(before._id)).endReason, 'cancelled');
  await settledEvent('cancelled');
  assert.equal(toMum(f).filter((c) => /cancelled their walk to hostel/.test(c.body)).length, 1);
  assert.match((await say(f.studentBsuid, 'CANCEL')).bodySummary, /no walk running/);
});

test('STATUS shows time left and how each contact was told', async () => {
  const f = await family();
  assert.match((await say(f.studentBsuid, 'STATUS')).bodySummary, /no walk running/);
  await say(f.studentBsuid, 'WALK 20 to hostel tell Mum, Dad');
  await settledEvent('started', 2);
  const reply = await say(f.studentBsuid, 'STATUS');
  assert.match(reply.bodySummary, /Walk to hostel: (19|20) min left/);
  assert.match(reply.bodySummary, /Mum: on WhatsApp/);
  assert.match(reply.bodySummary, /Dad: not on WhatsApp, SMS if you do not arrive/);
});

test('ARRIVED after expiry (within 24 hours) is a late arrival: Mum hears once, the alert is not repeated', async () => {
  const f = await family();
  await say(f.studentBsuid, 'WALK 20 to hostel tell Mum');
  const checkin = await active(f);
  await Checkin.updateOne({ _id: checkin._id }, { $set: { endTime: new Date(Date.now() - 1000) } });
  await watcher.runOnce();
  await settledEvent('not_arrived');
  assert.equal(toMum(f).filter((c) => /has not arrived at hostel/.test(c.body)).length, 1);
  await waitFor(() => h.http.calls.some((c) => c.provider === 'sms'));

  const reply = await say(f.studentBsuid, 'ARRIVED');
  assert.match(reply.bodySummary, /Glad you are safe/);
  await settledEvent('arrived_late');
  assert.equal(toMum(f).filter((c) => /after their check-in time/.test(c.body)).length, 1);
  assert.match((await say(f.studentBsuid, 'ARRIVED')).bodySummary, /no walk running/);
  assert.equal(toMum(f).filter((c) => /has not arrived/.test(c.body)).length, 1, 'alert not re-sent');
  assert.equal(toMum(f).filter((c) => /after their check-in time/.test(c.body)).length, 1, 'late message sent once');
});

test('ARRIVED more than 24 hours after expiry is refused', async () => {
  const f = await family();
  await say(f.studentBsuid, 'WALK 20 to hostel tell Mum');
  const checkin = await active(f);
  await Checkin.updateOne({ _id: checkin._id }, { $set: { status: 'expired', expiredAt: new Date(Date.now() - 25 * 3600000) } });
  assert.match((await say(f.studentBsuid, 'ARRIVED')).bodySummary, /no walk running/);
  assert.equal((await Checkin.findById(checkin._id)).status, 'expired');
});

test('a retried WALK webhook does not start a second watch', async () => {
  const f = await family();
  await say(f.studentBsuid, 'WALK 20 to hostel tell Mum', { sid: 'SMwalkretry' });
  await WhatsAppMessage.deleteMany({ replyToProviderId: 'SMwalkretry' }); // as if the reply claim was lost
  await say(f.studentBsuid, 'WALK 20 to hostel tell Mum', { sid: 'SMwalkretry' });
  assert.equal(await Checkin.countDocuments(), 1);
  await settledEvent('started');
  assert.equal(toMum(f).filter((c) => /started walking/.test(c.body)).length, 1);
});
