// SOS on WhatsApp: linked, opted-in contacts get it on WhatsApp too, while SMS and email go out
// exactly as before and never wait on WhatsApp.
const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { startHarness } = require('./helpers/harness');

let h;
let Contact;
let Identity;
let SosNote;
before(async () => {
  h = await startHarness();
  Contact = h.mongoose.model('Contact');
  Identity = h.mongoose.model('WhatsAppIdentity');
  SosNote = h.mongoose.model('SosNotification');
});
after(async () => { await h.stop(); });
beforeEach(async () => { await h.reset(); });

const waitFor = async (fn, ms = 4000) => {
  const end = Date.now() + ms;
  while (Date.now() < end) { if (await fn()) return; await new Promise((r) => setTimeout(r, 20)); }
  throw new Error('timed out waiting');
};
const sms = () => h.http.calls.filter((c) => c.provider === 'sms');
const wa = () => h.http.calls.filter((c) => c.provider === 'twilio');

async function family({ lastInboundAgoMs = 60000 } = {}) {
  const student = await h.createUser({ firstName: 'Amina', lastName: 'Test' });
  const mumIdentity = await Identity.create({ provider: 'twilio', bsuid: `KE.mum${Date.now()}`, optIn: { status: 'opted_in' }, lastInboundAt: new Date(Date.now() - lastInboundAgoMs) });
  const mum = await Contact.create({ userId: String(student.user._id), name: 'Mum', phone: '+254722000001', whatsAppIdentityId: mumIdentity._id });
  const dad = await Contact.create({ userId: String(student.user._id), name: 'Dad', phone: '+254722000002' });
  return { ...student, mum, dad, mumIdentity };
}
const sos = (f, body = {}) => h.api().post('/api/emergency/sos').set(f.auth).send({ additionalInfo: 'test', ...body });

test('SOS reaches the WhatsApp contact on WhatsApp and every contact by SMS', async () => {
  const f = await family();
  const res = await sos(f);
  assert.equal(res.status, 201);
  await waitFor(() => sms().length >= 2 && wa().length >= 1);
  assert.deepEqual(sms().map((c) => c.to).sort(), ['+254722000001', '+254722000002']);
  assert.equal(wa()[0].to, `whatsapp:${f.mumIdentity.bsuid}`);
  assert.match(wa()[0].body, /SOS: Amina Test needs help/);
  assert.match(wa()[0].body, /Reply ON MY WAY, REACHED or SECURITY/);
  await waitFor(async () => (await SosNote.countDocuments({ status: { $ne: 'pending' } })) === 2);
  const notes = await SosNote.find().lean();
  assert.deepEqual(notes.map((n) => n.status).sort(), ['refused', 'sent']);
});

test('the SOS response does not wait on WhatsApp, and SMS goes out first', async () => {
  const f = await family();
  h.http.control.delayMs.set(`whatsapp:${f.mumIdentity.bsuid}`, 1500);
  const started = Date.now();
  const res = await sos(f);
  assert.equal(res.status, 201);
  assert.ok(Date.now() - started < 1000, `responded in ${Date.now() - started}ms`);
  await waitFor(() => sms().length >= 2);
  assert.equal(await SosNote.countDocuments({ status: 'sent' }), 0, 'WhatsApp still in flight while SMS is out');
  await waitFor(async () => (await SosNote.countDocuments({ status: 'sent' })) === 1);
});

test('SMS still goes out when WhatsApp fails or is refused', async () => {
  const failing = await family();
  h.http.control.failTo.add(`whatsapp:${failing.mumIdentity.bsuid}`);
  await sos(failing);
  await waitFor(() => sms().length >= 2);
  await waitFor(async () => (await SosNote.countDocuments({ status: 'failed' })) === 1);

  await h.reset();
  const closed = await family({ lastInboundAgoMs: 30 * 3600000 });
  await sos(closed);
  await waitFor(() => sms().length >= 2);
  await waitFor(async () => (await SosNote.countDocuments({ reason: 'outside_window' })) === 1);
  assert.equal(wa().length, 0);
});

test('a second SOS to the same contact gets its own WhatsApp alert', async () => {
  const f = await family();
  await sos(f);
  await waitFor(() => wa().length >= 1);
  await sos(f);
  await waitFor(() => wa().length >= 2);
  assert.equal(await SosNote.countDocuments({ contactId: f.mum._id, event: 'sos' }), 2);
});
