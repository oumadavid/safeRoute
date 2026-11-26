// Sprint 5: the student's answers to a welfare check: SAFE, NEED HELP, CALL ME, on WhatsApp and in the app.
const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { startHarness, twilioInbound } = require('./helpers/harness');

let h;
let Contact;
let Identity;
let Incident;
let WelfareCheck;
let WelfareNote;
let User;
let WhatsAppMessage;
before(async () => {
  h = await startHarness();
  Contact = h.mongoose.model('Contact');
  Identity = h.mongoose.model('WhatsAppIdentity');
  Incident = h.mongoose.model('EmergencyIncident');
  WelfareCheck = h.mongoose.model('WelfareCheck');
  WelfareNote = h.mongoose.model('WelfareNotification');
  User = h.mongoose.model('User');
  WhatsAppMessage = h.mongoose.model('WhatsAppMessage');
});
after(async () => { await h.stop(); });
beforeEach(async () => { await h.reset(); });

const waitFor = async (fn, ms = 5000) => {
  const end = Date.now() + ms;
  while (Date.now() < end) { if (await fn()) return; await new Promise((r) => setTimeout(r, 20)); }
  throw new Error('timed out waiting');
};
let n = 0;
async function say(bsuid, body) {
  n += 1;
  const sid = `SMans${n}`;
  await h.twilioMessage(twilioInbound({ sid, from: bsuid, bsuid, body }));
  await h.settle();
  return WhatsAppMessage.findOne({ replyToProviderId: sid }).lean();
}
const person = async (tag, extra = {}) => Identity.create({ provider: 'twilio', bsuid: `KE.${tag}${++n}`, optIn: { status: 'opted_in' }, lastInboundAt: new Date(), ...extra });
const to = (identity) => h.http.calls.filter((c) => c.to === `whatsapp:${identity.bsuid}`);
const sms = () => h.http.calls.filter((c) => c.provider === 'sms');

/** Amina (linked), Mum (requester) and Dad, both linked contacts with phones; Mum has started a check. */
async function checkedOn({ start = true, ...userExtra } = {}) {
  const s = await h.createUser({ firstName: 'Amina', lastName: 'Test', phone: '+254700000111', ...userExtra });
  const aminaWa = await person('amina', { userId: s.user._id });
  const mumWa = await person('mum');
  const dadWa = await person('dad');
  const mum = await Contact.create({ userId: String(s.user._id), name: 'Mum', phone: '+254722000001', whatsAppIdentityId: mumWa._id });
  const dad = await Contact.create({ userId: String(s.user._id), name: 'Dad', phone: '+254722000002', whatsAppIdentityId: dadWa._id });
  if (start) {
    await say(mumWa.bsuid, 'CHECK');
    await waitFor(async () => {
      const c = await WelfareCheck.findOne({}).lean();
      return c && c.question && c.question.status === 'sent';
    });
  }
  h.http.calls.length = 0;
  return { ...s, aminaWa, mumWa, dadWa, mum, dad, check: await WelfareCheck.findOne({}).lean() };
}

async function escalate(check, contactIds) {
  await WelfareCheck.updateOne({ _id: check._id }, { $set: { status: 'escalated', escalatedAt: new Date(), escalatedContactIds: contactIds } });
}

test('SAFE: the check is answered and the requester hears it', async () => {
  const f = await checkedOn();
  const reply = await say(f.aminaWa.bsuid, 'SAFE');
  assert.match(reply.bodySummary, /We told Mum you are safe/);
  const check = await WelfareCheck.findById(f.check._id).lean();
  assert.equal(check.status, 'answered');
  assert.equal(check.answer, 'safe');
  assert.equal(check.answeredVia, 'whatsapp');
  await waitFor(() => to(f.mumWa).some((c) => /Amina says they are safe/.test(c.body)));
  assert.equal(to(f.dadWa).length, 0);
  assert.equal(await WelfareNote.countDocuments({ event: 'welfare_answer', contactId: f.mum._id }), 1);
});

test('SAFE answers the check but does not close an open SOS; the student is told to send CLOSE SOS', async () => {
  const f = await checkedOn();
  await h.api().post('/api/emergency/sos').set(f.auth).send({ additionalInfo: 'x' });
  const reply = await say(f.aminaWa.bsuid, 'SAFE');
  assert.match(reply.bodySummary, /We told Mum you are safe\. Your SOS is still open\. Reply CLOSE SOS to end it/);
  assert.equal((await WelfareCheck.findById(f.check._id).lean()).status, 'answered');
  assert.equal(await Incident.countDocuments({ userId: f.user._id, status: 'active' }), 1);
  await h.settle();
});

test('CALL ME: the requester is asked to call, with the student\'s number', async () => {
  const f = await checkedOn();
  const reply = await say(f.aminaWa.bsuid, 'call me');
  assert.match(reply.bodySummary, /We asked Mum to call you/);
  await waitFor(() => to(f.mumWa).some((c) => /Amina asks you to call them on \+254700000111/.test(c.body)));
  const check = await WelfareCheck.findById(f.check._id).lean();
  assert.equal(check.answer, 'call_me');
  assert.equal(check.status, 'answered');
});

test('NEED HELP opens an SOS through the shared path: SMS to every contact, WhatsApp, and the requester is told', async () => {
  const f = await checkedOn();
  h.http.control.failTo.add(`whatsapp:${f.dadWa.bsuid}`); // WhatsApp failing never stops SMS
  const reply = await say(f.aminaWa.bsuid, 'NEED HELP');
  assert.match(reply.bodySummary, /We have sent an SOS to your contacts/);
  const incident = await Incident.findOne({ userId: f.user._id }).lean();
  assert.equal(incident.status, 'active');
  assert.equal(incident.emergencyContacts.length, 2);
  const check = await WelfareCheck.findById(f.check._id).lean();
  assert.equal(check.answer, 'need_help');
  assert.equal(String(check.sosIncidentId), String(incident._id));
  await waitFor(() => sms().length === 2);
  await waitFor(() => to(f.mumWa).some((c) => /SOS: Amina/.test(c.body)));
  await waitFor(() => to(f.mumWa).some((c) => /Amina says they need help\. An SOS has gone to their contacts/.test(c.body)));
  await h.settle();
});

test('NEED HELP with an SOS already open does not open a second one', async () => {
  const f = await checkedOn();
  await h.api().post('/api/emergency/sos').set(f.auth).send({ additionalInfo: 'x' });
  const reply = await say(f.aminaWa.bsuid, 'I need help');
  assert.match(reply.bodySummary, /Your SOS is already open/);
  assert.equal(await Incident.countDocuments({ userId: f.user._id }), 1);
  assert.match(String((await WelfareCheck.findById(f.check._id).lean()).sosIncidentId), /^[0-9a-f]{24}$/);
  await h.settle();
});

test('NEED HELP from WhatsApp uses a location only when it is recent, and then starts live share', async () => {
  const fresh = await checkedOn();
  await User.updateOne({ _id: fresh.user._id }, { $set: { lastKnownLocation: { type: 'Point', coordinates: [37.0144, -1.1016] }, lastKnownLocationAt: new Date() } });
  assert.match((await say(fresh.aminaWa.bsuid, 'NEED HELP')).bodySummary, /with your live location/);
  const withPin = await Incident.findOne({ userId: fresh.user._id }).lean();
  assert.deepEqual(withPin.location.coordinates, [37.0144, -1.1016]);
  assert.equal(await h.mongoose.model('LiveShare').countDocuments({ userId: fresh.user._id, kind: 'sos' }), 1);
  await h.settle();

  await h.reset();
  const stale = await checkedOn();
  await User.updateOne({ _id: stale.user._id }, { $set: { lastKnownLocation: { type: 'Point', coordinates: [37.0144, -1.1016] }, lastKnownLocationAt: new Date(Date.now() - 60 * 60 * 1000) } });
  assert.match((await say(stale.aminaWa.bsuid, 'NEED HELP')).bodySummary, /Open SafeRoute to share your location/);
  const noPin = await Incident.findOne({ userId: stale.user._id }).lean();
  assert.equal(noPin.location && noPin.location.coordinates && noPin.location.coordinates.length ? 'pin' : 'none', 'none');
  assert.equal(noPin.locationDescription, 'Location unavailable');
  await h.settle();
});

test('a late NEED HELP still opens the SOS, once, and everyone told about the missing answer hears it', async () => {
  const f = await checkedOn();
  await escalate(f.check, [f.dad._id]);
  const [a, b] = await Promise.all([
    say(f.aminaWa.bsuid, 'NEED HELP'),
    h.api().post(`/api/welfare/${f.check._id}/answer`).set(f.auth).send({ answer: 'need_help' }),
  ]);
  assert.ok(a.bodySummary);
  assert.equal(b.status, 200);
  assert.equal(await Incident.countDocuments({ userId: f.user._id }), 1, 'one SOS only');
  const check = await WelfareCheck.findById(f.check._id).lean();
  assert.equal(check.status, 'answered_late');
  assert.equal(check.answer, 'need_help');
  await waitFor(async () => (await WelfareNote.countDocuments({ event: 'welfare_late_answer', status: 'sent' })) === 2);
  assert.ok(to(f.dadWa).some((c) => /Update on the safety check: Amina says they need help/.test(c.body)));
  await h.settle();
});

test('NEED HELP with no check open still opens an SOS', async () => {
  const f = await checkedOn({ start: false });
  const reply = await say(f.aminaWa.bsuid, 'NEED HELP');
  assert.match(reply.bodySummary, /We have sent an SOS/);
  assert.equal(await Incident.countDocuments({ userId: f.user._id, status: 'active' }), 1);
  await h.settle();
});

test('SAFE or CALL ME with nothing open says so; a contact cannot answer for the student', async () => {
  const f = await checkedOn({ start: false });
  assert.match((await say(f.aminaWa.bsuid, 'SAFE')).bodySummary, /No one is checking on you/);
  assert.match((await say(f.aminaWa.bsuid, 'CALL ME')).bodySummary, /No one is checking on you/);
  const g = await checkedOn();
  assert.match((await say(g.mumWa.bsuid, 'SAFE')).bodySummary, /for the person being checked on/);
  assert.equal((await WelfareCheck.findById(g.check._id).lean()).status, 'pending');
});

test('in the app: the student sees open checks and answers one; a second answer is refused', async () => {
  const f = await checkedOn();
  const open = await h.api().get('/api/welfare/open').set(f.auth);
  assert.equal(open.status, 200);
  assert.equal(open.body.data.length, 1);
  assert.equal(open.body.data[0].requesterName, 'Mum');

  const res = await h.api().post(`/api/welfare/${f.check._id}/answer`).set(f.auth).send({ answer: 'safe' });
  assert.equal(res.status, 200);
  assert.equal(res.body.check.status, 'answered');
  assert.equal(res.body.check.answeredVia, 'app');
  await waitFor(() => to(f.mumWa).some((c) => /Amina says they are safe/.test(c.body)));
  assert.equal((await h.api().post(`/api/welfare/${f.check._id}/answer`).set(f.auth).send({ answer: 'call_me' })).status, 409);
  assert.equal((await h.api().get('/api/welfare/open').set(f.auth)).body.data.length, 0);
});

test('in the app: NEED HELP uses the browser location; bad input, other users and no token are refused', async () => {
  const f = await checkedOn();
  assert.equal((await h.api().post(`/api/welfare/${f.check._id}/answer`).set(f.auth).send({ answer: 'maybe' })).status, 400);
  const other = await h.createUser({ firstName: 'Eve' });
  assert.equal((await h.api().post(`/api/welfare/${f.check._id}/answer`).set(other.auth).send({ answer: 'safe' })).status, 404);
  assert.equal((await h.api().post('/api/welfare/not-an-id/answer').set(f.auth).send({ answer: 'safe' })).status, 404);
  assert.equal((await h.api().get('/api/welfare/open')).status, 401);

  const res = await h.api().post(`/api/welfare/${f.check._id}/answer`).set(f.auth)
    .send({ answer: 'need_help', location: { lat: -1.1, lng: 37.01 } });
  assert.equal(res.status, 200);
  assert.equal(res.body.sos.opened, true);
  assert.equal(res.body.sos.live, true);
  const incident = await Incident.findById(res.body.sos.incidentId).lean();
  assert.deepEqual(incident.location.coordinates, [37.01, -1.1]);
  await h.settle();
});
