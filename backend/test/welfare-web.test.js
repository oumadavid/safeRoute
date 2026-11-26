// Sprint 5: the student's welfare-check history and the admin list of unanswered checks.
const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { startHarness } = require('./helpers/harness');

let h;
let Contact;
let WelfareCheck;
before(async () => {
  h = await startHarness();
  Contact = h.mongoose.model('Contact');
  WelfareCheck = h.mongoose.model('WelfareCheck');
});
after(async () => { await h.stop(); });
beforeEach(async () => { await h.reset(); });

let n = 0;
async function history(extra = {}) {
  const s = await h.createUser({ firstName: 'Amina', lastName: 'Test', ...extra });
  const mum = await Contact.create({ userId: String(s.user._id), name: 'Mum', phone: '+254722000001' });
  const dad = await Contact.create({ userId: String(s.user._id), name: 'Dad', phone: '+254722000002' });
  const base = { userId: s.user._id, expiresAt: new Date() };
  await WelfareCheck.create([
    { ...base, requesterContactId: mum._id, requesterName: 'Mum', requestMessageId: `h${++n}`, status: 'answered', answer: 'safe', answeredAt: new Date(), answeredVia: 'whatsapp' },
    { ...base, requesterContactId: dad._id, requesterName: 'Dad', requestMessageId: `h${++n}`, status: 'escalated', escalatedAt: new Date(), contactReachedByName: 'Mum', respondedBy: [{ contactId: mum._id, contactName: 'Mum', response: 'reached', respondedAt: new Date() }] },
    { ...base, requesterContactId: mum._id, requesterName: 'Mum', requestMessageId: `h${++n}`, status: 'answered_late', answer: 'call_me', escalatedAt: new Date(), answeredAt: new Date(), answeredVia: 'app' },
  ]);
  return s;
}

test('the student sees who checked on them, when, and the outcome, even with checks switched off', async () => {
  const s = await history({ notificationSettings: { welfareChecks: false } });
  const res = await h.api().get('/api/welfare/history').set(s.auth);
  assert.equal(res.status, 200);
  assert.equal(res.body.data.length, 3);
  const byStatus = Object.fromEntries(res.body.data.map((c) => [c.status, c]));
  assert.equal(byStatus.answered.requesterName, 'Mum');
  assert.equal(byStatus.answered.answer, 'safe');
  assert.equal(byStatus.escalated.requesterName, 'Dad');
  assert.equal(byStatus.escalated.contactReachedByName, 'Mum');
  assert.equal(byStatus.answered_late.answer, 'call_me');
  assert.ok(res.body.data.every((c) => c.createdAt));
  // Internal fields are not exposed.
  assert.equal(res.body.data[0].question, undefined);
  assert.equal(res.body.data[0].requestMessageId, undefined);
});

test("a student never sees another student's checks", async () => {
  await history();
  const other = await h.createUser({ firstName: 'Eve' });
  assert.equal((await h.api().get('/api/welfare/history').set(other.auth)).body.data.length, 0);
  assert.equal((await h.api().get('/api/welfare/history')).status, 401);
});

test('admins see unanswered welfare checks with the latest contact reply; others cannot', async () => {
  await history();
  const stranger = await h.createUser();
  assert.equal((await h.api().get('/api/admin/emergencies').set(stranger.auth)).status, 403);
  assert.equal((await h.api().get('/api/admin/emergencies')).status, 401);

  const admin = await h.createUser({ role: 'admin' });
  const res = await h.api().get('/api/admin/emergencies').set(admin.auth);
  assert.equal(res.status, 200);
  // Only checks that escalated (no answer in time) are listed.
  assert.equal(res.body.welfareChecks.length, 2);
  const open = res.body.welfareChecks.find((w) => w.status === 'escalated');
  assert.equal(open.student.name, 'Amina Test');
  assert.equal(open.requesterName, 'Dad');
  assert.equal(open.contactReachedByName, 'Mum');
  assert.equal(open.latestReply.response, 'reached');
  const late = res.body.welfareChecks.find((w) => w.status === 'answered_late');
  assert.equal(late.answer, 'call_me');
});
