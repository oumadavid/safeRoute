// An SOS is closed only by the student (CLOSE SOS on WhatsApp, or the web) or an admin — never by a contact.
// SAFE answers a welfare check and never closes an SOS (Sprint 5).
const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { startHarness, twilioInbound } = require('./helpers/harness');

let h;
let Contact;
let Identity;
let Incident;
let SosNote;
let Notification;
let WhatsAppMessage;
before(async () => {
  h = await startHarness();
  Contact = h.mongoose.model('Contact');
  Identity = h.mongoose.model('WhatsAppIdentity');
  Incident = h.mongoose.model('EmergencyIncident');
  SosNote = h.mongoose.model('SosNotification');
  Notification = h.mongoose.model('Notification');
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
  const sid = `SMres${n}`;
  await h.twilioMessage(twilioInbound({ sid, from: bsuid, bsuid, body }));
  await h.settle();
  return WhatsAppMessage.findOne({ replyToProviderId: sid }).lean();
}
const person = async (tag, extra = {}) => Identity.create({ provider: 'twilio', bsuid: `KE.${tag}${++n}`, optIn: { status: 'opted_in' }, lastInboundAt: new Date(), ...extra });
const to = (identity) => h.http.calls.filter((c) => c.to === `whatsapp:${identity.bsuid}`);

async function sosFamily() {
  const student = await h.createUser({ firstName: 'Amina', lastName: 'Test' });
  const aminaWa = await person('amina', { userId: student.user._id });
  const mumWa = await person('mum');
  const mum = await Contact.create({ userId: String(student.user._id), name: 'Mum', phone: '+254722000001', whatsAppIdentityId: mumWa._id });
  const res = await h.api().post('/api/emergency/sos').set(student.auth).send({ additionalInfo: 'x' });
  await waitFor(async () => (await SosNote.countDocuments({ event: 'sos', status: 'sent' })) === 1);
  h.http.calls.length = 0;
  return { ...student, aminaWa, mumWa, mum, incidentId: res.body.incident._id };
}

test('a contact cannot close the SOS, with REACHED, SAFE or CLOSE SOS', async () => {
  const f = await sosFamily();
  await say(f.mumWa.bsuid, 'REACHED');
  const safe = await say(f.mumWa.bsuid, 'SAFE');
  assert.match(safe.bodySummary, /for the person being checked on/);
  const close = await say(f.mumWa.bsuid, 'CLOSE SOS');
  assert.match(close.bodySummary, /Only the person who sent the SOS can close it/);
  assert.equal((await Incident.findById(f.incidentId).lean()).status, 'active');
});

test('SAFE does not close an SOS: the student is told to send CLOSE SOS, which closes it; contacts are told; replies then stop', async () => {
  const f = await sosFamily();
  await say(f.mumWa.bsuid, 'REACHED');
  const safe = await say(f.aminaWa.bsuid, "I'm safe");
  assert.match(safe.bodySummary, /Your SOS is still open\. Reply CLOSE SOS to end it/);
  assert.equal((await Incident.findById(f.incidentId).lean()).status, 'active');

  const reply = await say(f.aminaWa.bsuid, 'CLOSE SOS');
  assert.match(reply.bodySummary, /Glad you are safe/);
  const incident = await Incident.findById(f.incidentId).lean();
  assert.equal(incident.status, 'resolved');
  assert.equal(incident.resolvedBy, 'student');
  assert.ok(incident.resolvedAt instanceof Date);
  await waitFor(() => to(f.mumWa).some((c) => /says they are safe/.test(c.body)));
  assert.match((await say(f.mumWa.bsuid, 'ON MY WAY')).bodySummary, /no open alert/);
  assert.match((await say(f.aminaWa.bsuid, 'CLOSE SOS')).bodySummary, /no SOS open/);
  assert.match((await say(f.aminaWa.bsuid, 'SAFE')).bodySummary, /No one is checking on you/);
});

test('a phone keyboard apostrophe (I’m safe) is understood, and still does not close the SOS', async () => {
  const f = await sosFamily();
  const reply = await say(f.aminaWa.bsuid, 'I’m safe.');
  assert.match(reply.bodySummary, /Reply CLOSE SOS/);
  assert.equal((await Incident.findById(f.incidentId).lean()).status, 'active');
  assert.match((await say(f.aminaWa.bsuid, 'close sos.')).bodySummary, /Glad you are safe/);
  assert.equal((await Incident.findById(f.incidentId).lean()).status, 'resolved');
});

test('CLOSE SOS closes every SOS the student still has open, not only the newest', async () => {
  const f = await sosFamily();
  const second = await h.api().post('/api/emergency/sos').set(f.auth).send({ additionalInfo: 'again' });
  assert.equal(second.status, 201);
  assert.equal((await h.api().get('/api/emergency/active').set(f.auth)).body.data.length, 2);

  const reply = await say(f.aminaWa.bsuid, 'CLOSE SOS');
  assert.match(reply.bodySummary, /Glad you are safe/);
  assert.equal(await Incident.countDocuments({ userId: f.user._id, status: 'active' }), 0);
  assert.equal((await h.api().get('/api/emergency/active').set(f.auth)).body.data.length, 0);
  await h.settle();
});

test('the student closes it from the web; doing it twice tells contacts once', async () => {
  const f = await sosFamily();
  const close = () => h.api().patch(`/api/emergency/incidents/${f.incidentId}/status`).set(f.auth).send({ status: 'resolved' });
  const [a, b] = await Promise.all([close(), close()]);
  assert.equal(a.status, 200);
  assert.equal(b.status, 200);
  assert.equal(a.body.incident.status, 'resolved');
  await waitFor(() => to(f.mumWa).some((c) => /says they are safe/.test(c.body)));
  await new Promise((r) => setTimeout(r, 150));
  assert.equal(to(f.mumWa).filter((c) => /says they are safe/.test(c.body)).length, 1);
});

test('an admin can close it (and the student is told); a non-admin cannot use the admin route', async () => {
  const f = await sosFamily();
  const stranger = await h.createUser();
  assert.equal((await h.api().post(`/api/admin/emergencies/${f.incidentId}/close`).set(stranger.auth)).status, 403);
  assert.equal((await h.api().post(`/api/admin/emergencies/${f.incidentId}/close`)).status, 401);

  const admin = await h.createUser({ role: 'admin' });
  const res = await h.api().post(`/api/admin/emergencies/${f.incidentId}/close`).set(admin.auth);
  assert.equal(res.status, 200);
  const incident = await Incident.findById(f.incidentId).lean();
  assert.equal(incident.status, 'resolved');
  assert.equal(incident.resolvedBy, 'admin');
  assert.equal(String(incident.resolvedByAdminId), String(admin.user._id));
  await waitFor(async () => (await Notification.countDocuments({ userId: f.user._id, type: 'contact_reply', title: /SOS was closed/ })) === 1);
  assert.equal((await h.api().post(`/api/admin/emergencies/${f.incidentId}/close`).set(admin.auth)).status, 409);
});

test('admins see open SOS and missed check-ins with the latest contact reply; others cannot', async () => {
  const f = await sosFamily();
  await say(f.mumWa.bsuid, 'ON MY WAY');
  await say(f.mumWa.bsuid, 'REACHED');
  const stranger = await h.createUser();
  assert.equal((await h.api().get('/api/admin/emergencies').set(stranger.auth)).status, 403);

  const admin = await h.createUser({ role: 'admin' });
  const res = await h.api().get('/api/admin/emergencies').set(admin.auth);
  assert.equal(res.status, 200);
  const sos = res.body.sos.find((s) => String(s._id) === String(f.incidentId));
  assert.equal(sos.status, 'active');
  assert.equal(sos.student.name, 'Amina Test');
  assert.equal(sos.contactReachedByName, 'Mum');
  assert.equal(sos.latestReply.response, 'reached');
  assert.deepEqual(sos.replies.map((r) => r.response), ['on_my_way', 'reached']);
  assert.ok(Array.isArray(res.body.missedCheckins));
});

test('another student cannot close someone else\'s SOS from the web', async () => {
  const f = await sosFamily();
  const other = await h.createUser();
  const res = await h.api().patch(`/api/emergency/incidents/${f.incidentId}/status`).set(other.auth).send({ status: 'resolved' });
  assert.equal(res.status, 404);
  assert.equal((await Incident.findById(f.incidentId).lean()).status, 'active');
});
