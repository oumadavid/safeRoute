// Sprint 5: no answer in time. The watcher escalates once; an answer and the timeout never both win;
// a contact's REACHED never answers the check; there is no automatic SOS.
const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { startHarness, twilioInbound } = require('./helpers/harness');

let h;
let Contact;
let Identity;
let Incident;
let Notification;
let WelfareCheck;
let WelfareNote;
let WhatsAppMessage;
let watcher;
let escalation;
let student;
let effects;
before(async () => {
  h = await startHarness();
  Contact = h.mongoose.model('Contact');
  Identity = h.mongoose.model('WhatsAppIdentity');
  Incident = h.mongoose.model('EmergencyIncident');
  Notification = h.mongoose.model('Notification');
  WelfareCheck = h.mongoose.model('WelfareCheck');
  WelfareNote = h.mongoose.model('WelfareNotification');
  WhatsAppMessage = h.mongoose.model('WhatsAppMessage');
  watcher = require('../services/checkinWatcher');
  escalation = require('../services/welfareEscalation');
  student = require('../services/welfareStudent');
  effects = require('../services/contactReplyEffects');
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
  const sid = `SMesc${n}`;
  await h.twilioMessage(twilioInbound({ sid, from: bsuid, bsuid, body }));
  await h.settle();
  return WhatsAppMessage.findOne({ replyToProviderId: sid }).lean();
}
const person = async (tag, extra = {}) => Identity.create({ provider: 'twilio', bsuid: `KE.${tag}${++n}`, optIn: { status: 'opted_in' }, lastInboundAt: new Date(), ...extra });
const to = (identity) => h.http.calls.filter((c) => c.to === `whatsapp:${identity.bsuid}`);
const later = (ms = 6 * 60 * 1000) => new Date(Date.now() + ms);

/** Amina; Mum (requester), Dad (linked), Gran (saved, not on WhatsApp); an admin; Mum has started a check. */
async function started() {
  const s = await h.createUser({ firstName: 'Amina', lastName: 'Test' });
  const admin = await h.createUser({ firstName: 'Ada', role: 'admin' });
  const aminaWa = await person('amina', { userId: s.user._id });
  const mumWa = await person('mum');
  const dadWa = await person('dad');
  const mum = await Contact.create({ userId: String(s.user._id), name: 'Mum', phone: '+254722000001', whatsAppIdentityId: mumWa._id });
  const dad = await Contact.create({ userId: String(s.user._id), name: 'Dad', phone: '+254722000002', whatsAppIdentityId: dadWa._id });
  const gran = await Contact.create({ userId: String(s.user._id), name: 'Gran', phone: '+254722000003' });
  await say(mumWa.bsuid, 'CHECK');
  await waitFor(async () => {
    const c = await WelfareCheck.findOne({}).lean();
    return c && c.question && c.question.status === 'sent';
  });
  h.http.calls.length = 0;
  return { ...s, admin, aminaWa, mumWa, dadWa, mum, dad, gran, check: await WelfareCheck.findOne({}).lean() };
}

test('nothing happens before the timeout', async () => {
  const f = await started();
  await watcher.runOnce(new Date(Date.now() + 60 * 1000));
  assert.equal((await WelfareCheck.findById(f.check._id).lean()).status, 'pending');
  assert.equal(await WelfareNote.countDocuments({}), 0);
});

test('no answer in time: requester, the other WhatsApp contacts, admins and the student are told; no SOS, no SMS', async () => {
  const f = await started();
  await watcher.runOnce(later());
  const check = await WelfareCheck.findById(f.check._id).lean();
  assert.equal(check.status, 'escalated');
  assert.deepEqual(check.escalatedContactIds.map(String), [String(f.dad._id)]);

  await waitFor(() => to(f.mumWa).some((c) => /No reply from Amina Test within 5 minutes/.test(c.body)));
  await waitFor(() => to(f.dadWa).some((c) => /Mum asked SafeRoute to check on Amina Test and there was no reply within 5 minutes/.test(c.body)));
  assert.equal(to(f.mumWa).filter((c) => /asked SafeRoute to check on/.test(c.body)).length, 0, 'the requester is not told twice');
  assert.equal(await WelfareNote.countDocuments({ contactId: f.gran._id }), 0);
  assert.equal(await Notification.countDocuments({ userId: f.admin.user._id, type: 'welfare_check', title: /no reply/ }), 1);
  assert.equal(await Notification.countDocuments({ userId: f.user._id, type: 'welfare_check', title: /did not answer/ }), 1);
  assert.equal(await Incident.countDocuments({}), 0, 'silence never opens an SOS');
  assert.equal(h.http.calls.filter((c) => c.provider === 'sms').length, 0);
});

test('two watcher passes at once escalate once', async () => {
  const f = await started();
  const when = later();
  await Promise.all([watcher.runOnce(when), watcher.runOnce(when), escalation.escalateDue(when)]);
  await h.settle();
  assert.equal(await WelfareNote.countDocuments({ event: 'welfare_no_reply' }), 1);
  assert.equal(await WelfareNote.countDocuments({ event: 'welfare_escalation' }), 1);
  assert.equal(to(f.dadWa).length, 1);
  assert.equal(await Notification.countDocuments({ userId: f.admin.user._id, type: 'welfare_check' }), 1);
});

test('an answer in time stops the escalation', async () => {
  const f = await started();
  await say(f.aminaWa.bsuid, 'SAFE');
  await watcher.runOnce(later());
  assert.equal((await WelfareCheck.findById(f.check._id).lean()).status, 'answered');
  assert.equal(await WelfareNote.countDocuments({ event: { $in: ['welfare_no_reply', 'welfare_escalation'] } }), 0);
  assert.equal(to(f.dadWa).length, 0);
});

test('the timeout first, then the answer: it is a late answer, passed to everyone who was told', async () => {
  const f = await started();
  await watcher.runOnce(later());
  const reply = await say(f.aminaWa.bsuid, 'SAFE');
  assert.match(reply.bodySummary, /We told Mum you are safe/);
  const check = await WelfareCheck.findById(f.check._id).lean();
  assert.equal(check.status, 'answered_late');
  await waitFor(() => to(f.dadWa).some((c) => /Update on the safety check: Amina says they are safe/.test(c.body)));
  await waitFor(() => to(f.mumWa).some((c) => /Update on the safety check: Amina says they are safe/.test(c.body)));
});

test('an answer and the watcher at the same moment: exactly one transition wins, and the requester hears the answer once', async () => {
  // The answer starts 0 to 40 ms after the watcher pass, so the two overlap at different points.
  // Which side wins depends on timing; the invariants must hold either way. The two tests below force
  // each winner at the exact critical moment.
  const delays = [0, 0, 1, 2, 3, 5, 8, 12, 20, 40];
  for (let round = 0; round < delays.length; round += 1) {
    await h.reset();
    const f = await started();
    // The check is already due, so both the answer and the watcher are allowed to act on it.
    await WelfareCheck.updateOne({ _id: f.check._id }, { $set: { expiresAt: new Date(Date.now() - 1000) } });
    const now = new Date();
    const [answered] = await Promise.all([
      new Promise((r) => setTimeout(r, delays[round]))
        .then(() => student.answerChecks({ userId: f.user._id, answer: 'safe', via: 'whatsapp', now })),
      escalation.escalateDue(now),
    ]);
    await h.settle();
    const check = await WelfareCheck.findById(f.check._id).lean();
    assert.equal(answered.recorded.length, 1, 'the answer is always recorded, on time or late');
    const escalated = await WelfareNote.countDocuments({ event: { $in: ['welfare_no_reply', 'welfare_escalation'] } });
    if (check.status === 'answered') {
      assert.equal(answered.recorded[0].late, false);
      assert.equal(escalated, 0, 'the answer won: no escalation');
      assert.equal(await WelfareNote.countDocuments({ event: 'welfare_answer', contactId: f.mum._id }), 1);
    } else {
      assert.equal(check.status, 'answered_late', `round ${round}: ${check.status}`);
      assert.equal(answered.recorded[0].late, true);
      assert.equal(escalated, 2, 'the watcher won: escalation sent once');
      assert.equal(await WelfareNote.countDocuments({ event: 'welfare_late_answer' }), 2);
      assert.equal(await WelfareNote.countDocuments({ event: 'welfare_answer' }), 0);
    }
    assert.equal(await WelfareNote.countDocuments({ contactId: f.mum._id, event: { $in: ['welfare_answer', 'welfare_late_answer'] } }), 1);
  }
});

test('forced: the answer has read the check as waiting, then the watcher claims it: the answer becomes a late answer', async () => {
  const f = await started();
  await WelfareCheck.updateOne({ _id: f.check._id }, { $set: { expiresAt: new Date(Date.now() - 1000) } });
  const now = new Date();
  const [seen] = await student.openChecksFor(f.user._id, now);
  assert.equal(seen.status, 'pending', 'the answer saw a waiting check');
  assert.equal(await escalation.escalateDue(now), 1, 'the watcher claims it in between');
  const result = await student.recordAnswer(seen, { answer: 'safe', via: 'app', now });
  assert.equal(result.late, true);
  assert.equal(result.check.status, 'answered_late');
  assert.equal(await escalation.escalateDue(new Date()), 0, 'nothing left to escalate');
});

test('forced: the watcher has found the check as due, then the answer lands: the watcher claims nothing', async () => {
  const f = await started();
  await WelfareCheck.updateOne({ _id: f.check._id }, { $set: { expiresAt: new Date(Date.now() - 1000) } });
  const now = new Date();
  const due = await WelfareCheck.find({ status: 'pending', expiresAt: { $lte: now } }).lean();
  assert.equal(due.length, 1, 'the watcher saw a due check');
  const result = await student.recordAnswer(due[0], { answer: 'safe', via: 'app', now });
  assert.equal(result.late, false);
  assert.equal(await escalation.escalateDue(now), 0, 'its claim finds the check already answered');
  assert.equal((await WelfareCheck.findById(f.check._id).lean()).status, 'answered');
  assert.equal(await WelfareNote.countDocuments({ event: { $in: ['welfare_no_reply', 'welfare_escalation'] } }), 0);
});

test("after an escalation contacts can reply; REACHED is recorded but never answers the check", async () => {
  const f = await started();
  await watcher.runOnce(later());
  await waitFor(async () => (await WelfareNote.countDocuments({ event: 'welfare_escalation', status: 'sent' })) === 1);
  h.http.calls.length = 0;

  const reply = await say(f.dadWa.bsuid, 'REACHED');
  assert.match(reply.bodySummary, /recorded that you reached Amina/);
  let check = await WelfareCheck.findById(f.check._id).lean();
  assert.equal(check.status, 'escalated', 'REACHED does not answer the check');
  assert.equal(check.contactReachedByName, 'Dad');
  assert.equal(effects.isResolved('welfare', check), false);
  await waitFor(() => to(f.mumWa).some((c) => /Dad says they have reached Amina Test/.test(c.body)));
  await waitFor(async () => (await Notification.countDocuments({ userId: f.admin.user._id, title: /reached/ })) === 1);
  await waitFor(async () => (await Notification.countDocuments({ userId: f.user._id, type: 'contact_reply' })) === 1);

  assert.match((await say(f.mumWa.bsuid, 'ON MY WAY')).bodySummary, /on your way/);
  await say(f.aminaWa.bsuid, 'SAFE');
  check = await WelfareCheck.findById(f.check._id).lean();
  assert.equal(check.status, 'answered_late');
  assert.equal(effects.isResolved('welfare', check), true);
  assert.deepEqual(check.respondedBy.map((r) => r.response), ['reached', 'on_my_way']);
  assert.match((await say(f.dadWa.bsuid, 'REACHED')).bodySummary, /no open alert/);
});
