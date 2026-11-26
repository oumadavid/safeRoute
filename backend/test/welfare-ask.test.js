// Sprint 5: how the student is asked. Always in the app; on WhatsApp when linked and opted in.
// The requester's reply is the same either way.
const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { startHarness, twilioInbound } = require('./helpers/harness');

let h;
let Contact;
let Identity;
let WelfareCheck;
let Notification;
let WhatsAppMessage;
before(async () => {
  h = await startHarness();
  Contact = h.mongoose.model('Contact');
  Identity = h.mongoose.model('WhatsAppIdentity');
  WelfareCheck = h.mongoose.model('WelfareCheck');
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
  const sid = `SMask${n}`;
  await h.twilioMessage(twilioInbound({ sid, from: bsuid, bsuid, body }));
  await h.settle();
  return WhatsAppMessage.findOne({ replyToProviderId: sid }).lean();
}
const person = async (tag, extra = {}) => Identity.create({ provider: 'twilio', bsuid: `KE.${tag}${++n}`, optIn: { status: 'opted_in' }, lastInboundAt: new Date(), ...extra });
const to = (identity) => h.http.calls.filter((c) => c.to === `whatsapp:${identity.bsuid}`);
const asked = async () => {
  await waitFor(async () => {
    const c = await WelfareCheck.findOne({}).lean();
    return c && c.question && c.question.status && c.question.status !== 'pending';
  });
  return WelfareCheck.findOne({}).lean();
};

async function family(studentIdentity) {
  const s = await h.createUser({ firstName: 'Amina', lastName: 'Test' });
  const aminaWa = studentIdentity ? await person('amina', { userId: s.user._id, ...studentIdentity }) : null;
  const mumWa = await person('mum');
  await Contact.create({ userId: String(s.user._id), name: 'Mum', phone: '+254722000001', whatsAppIdentityId: mumWa._id });
  return { ...s, aminaWa, mumWa };
}

test('a linked, opted-in student inside their window is asked on WhatsApp and in the app', async () => {
  const f = await family({});
  const reply = await say(f.mumWa.bsuid, 'CHECK');
  const check = await asked();
  assert.equal(check.question.status, 'sent');
  const question = to(f.aminaWa);
  assert.equal(question.length, 1);
  assert.match(question[0].body, /Mum asked SafeRoute to check on you\. Are you safe\? Reply SAFE, NEED HELP or CALL ME/);
  await waitFor(async () => (await Notification.countDocuments({ userId: f.user._id, type: 'welfare_check' })) === 1);
  assert.match(reply.bodySummary, /We asked Amina if they are safe/);
});

for (const [label, identity, reason] of [
  ['not linked to WhatsApp', null, 'not_linked'],
  ['linked but not opted in', { optIn: { status: 'none' } }, 'not_opted_in'],
  ['opted out', { optIn: { status: 'opted_out' } }, 'opted_out'],
  ['outside the 24-hour window', { lastInboundAt: new Date(Date.now() - 25 * 60 * 60 * 1000) }, 'outside_window'],
]) {
  test(`a student ${label} is still asked in the app, and the requester hears the same as always`, async () => {
    const f = await family(identity);
    const reply = await say(f.mumWa.bsuid, 'CHECK');
    const check = await asked();
    assert.equal(check.question.status, 'refused');
    assert.equal(check.question.reason, reason);
    if (f.aminaWa) assert.equal(to(f.aminaWa).length, 0);
    await waitFor(async () => (await Notification.countDocuments({ userId: f.user._id, type: 'welfare_check' })) === 1);
    assert.equal(reply.bodySummary, 'PLACEHOLDER: We asked Amina if they are safe. We will tell you their answer, or tell you if they do not answer within 5 minutes.');
  });
}

test('the welfare_question template is used when one is configured', async () => {
  process.env.TWILIO_CONTENT_SID_WELFARE_QUESTION = 'HXwelfaretest';
  try {
    const f = await family({ lastInboundAt: new Date(Date.now() - 25 * 60 * 60 * 1000) });
    await say(f.mumWa.bsuid, 'CHECK');
    const check = await asked();
    assert.equal(check.question.status, 'sent');
    const [call] = to(f.aminaWa);
    assert.equal(call.contentSid, 'HXwelfaretest');
    assert.deepEqual(JSON.parse(call.contentVariables), { 1: 'Mum' });
  } finally {
    delete process.env.TWILIO_CONTENT_SID_WELFARE_QUESTION;
  }
});
