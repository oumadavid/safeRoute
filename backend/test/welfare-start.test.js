// Sprint 5: who can start a welfare check with CHECK, the limits, and the numbered choice.
const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { startHarness, twilioInbound } = require('./helpers/harness');
const config = require('../config/welfareCheck');

let h;
let Contact;
let Identity;
let WelfareCheck;
let WhatsAppMessage;
before(async () => {
  h = await startHarness();
  Contact = h.mongoose.model('Contact');
  Identity = h.mongoose.model('WhatsAppIdentity');
  WelfareCheck = h.mongoose.model('WelfareCheck');
  WhatsAppMessage = h.mongoose.model('WhatsAppMessage');
});
after(async () => { await h.stop(); });
beforeEach(async () => { await h.reset(); });

let n = 0;
async function say(bsuid, body, sid) {
  n += 1;
  const messageSid = sid || `SMws${n}`;
  await h.twilioMessage(twilioInbound({ sid: messageSid, from: bsuid, bsuid, body }));
  await h.settle();
  return WhatsAppMessage.findOne({ replyToProviderId: messageSid }).lean();
}
const person = async (tag, extra = {}) => Identity.create({ provider: 'twilio', bsuid: `KE.${tag}${++n}`, optIn: { status: 'opted_in' }, lastInboundAt: new Date(), ...extra });
const to = (identity) => h.http.calls.filter((c) => c.to === `whatsapp:${identity.bsuid}`);

async function student(firstName, extra = {}) {
  const s = await h.createUser({ firstName, lastName: 'Test', ...extra });
  const wa = await person(firstName.toLowerCase(), { userId: s.user._id });
  return { ...s, wa };
}
const saveContact = (s, name, identity) => Contact.create({ userId: String(s.user._id), name, phone: `+2547220${String(++n).padStart(5, '0')}`, whatsAppIdentityId: identity && identity._id });

test('a saved, opted-in contact starts a check with CHECK; it waits for the student with a 5-minute timeout', async () => {
  const amina = await student('Amina');
  const mumWa = await person('mum');
  await saveContact(amina, 'Mum', mumWa);

  const before = Date.now();
  const reply = await say(mumWa.bsuid, 'CHECK');
  assert.match(reply.bodySummary, /We asked Amina if they are safe/);
  assert.match(reply.bodySummary, /5 minutes/);
  const check = await WelfareCheck.findOne({ userId: amina.user._id }).lean();
  assert.equal(check.status, 'pending');
  assert.equal(check.requesterName, 'Mum');
  const wait = check.expiresAt.getTime() - before;
  assert.ok(wait >= config.TIMEOUT_MS - 1000 && wait <= config.TIMEOUT_MS + 5000, `timeout ${wait}`);
});

test('a retried webhook for the same CHECK starts one check', async () => {
  const amina = await student('Amina');
  const mumWa = await person('mum');
  await saveContact(amina, 'Mum', mumWa);
  await say(mumWa.bsuid, 'CHECK ON Amina', 'SMsame');
  await h.twilioMessage(twilioInbound({ sid: 'SMsame', from: mumWa.bsuid, bsuid: mumWa.bsuid, body: 'CHECK ON Amina' }));
  await h.settle();
  assert.equal(await WelfareCheck.countDocuments({}), 1);
});

test('a stranger is refused and nothing is sent to the student', async () => {
  const amina = await student('Amina');
  const stranger = await person('stranger');
  const reply = await say(stranger.bsuid, 'CHECK ON Amina');
  assert.match(reply.bodySummary, /You can only check on someone who saved you/);
  assert.equal(await WelfareCheck.countDocuments({}), 0);
  assert.equal(to(amina.wa).length, 0);
});

test("another student's contact cannot check on a student who did not save them", async () => {
  const amina = await student('Amina');
  const bob = await student('Bob');
  const bobsMum = await person('bobsmum');
  await saveContact(bob, 'Mum', bobsMum);
  const reply = await say(bobsMum.bsuid, 'CHECK ON Amina');
  assert.match(reply.bodySummary, /could not find "Amina"/);
  assert.doesNotMatch(reply.bodySummary, /Amina Test/);
  assert.equal(await WelfareCheck.countDocuments({ userId: amina.user._id }), 0);
  assert.equal(to(amina.wa).length, 0);
});

test('a linked contact who has not opted in, or has opted out, is refused the same way', async () => {
  const amina = await student('Amina');
  const notIn = await person('notin', { optIn: { status: 'none' } });
  const out = await person('out', { optIn: { status: 'opted_out' } });
  await saveContact(amina, 'Aunt', notIn);
  await saveContact(amina, 'Uncle', out);
  assert.match((await say(notIn.bsuid, 'CHECK')).bodySummary, /You can only check on someone/);
  // An opted-out person gets no reply at all except the STOP confirmation; nothing starts.
  await say(out.bsuid, 'CHECK');
  assert.equal(await WelfareCheck.countDocuments({}), 0);
  assert.equal(to(amina.wa).length, 0);
});

test('when the student has switched checks off the requester is told neutrally and nothing starts', async () => {
  const amina = await student('Amina', { notificationSettings: { welfareChecks: false } });
  const mumWa = await person('mum');
  await saveContact(amina, 'Mum', mumWa);
  const reply = await say(mumWa.bsuid, 'CHECK');
  assert.match(reply.bodySummary, /Safety checks are not available for Amina/);
  assert.doesNotMatch(reply.bodySummary, /switched|turned|off|WhatsApp/i);
  assert.equal(await WelfareCheck.countDocuments({}), 0);
});

test('the setting is on by default and can be switched off through the settings API', async () => {
  const amina = await student('Amina');
  const got = await h.api().get('/api/user/notifications').set(amina.auth);
  assert.equal(got.body.welfareChecks, true);
  const put = await h.api().put('/api/user/notifications').set(amina.auth).send({ welfareChecks: false });
  assert.equal(put.body.welfareChecks, false);
});

test('only one check per student at a time', async () => {
  const amina = await student('Amina');
  const mumWa = await person('mum');
  const dadWa = await person('dad');
  await saveContact(amina, 'Mum', mumWa);
  await saveContact(amina, 'Dad', dadWa);
  await say(mumWa.bsuid, 'CHECK');
  const second = await say(dadWa.bsuid, 'CHECK');
  assert.match(second.bodySummary, /already running/);
  assert.equal(await WelfareCheck.countDocuments({}), 1);
});

test('one contact can start at most the configured number of checks per student per hour', async () => {
  const amina = await student('Amina');
  const mumWa = await person('mum');
  const mum = await saveContact(amina, 'Mum', mumWa);
  for (let i = 0; i < config.LIMITS.perContactPerStudentPerHour; i += 1) {
    await WelfareCheck.create({ userId: amina.user._id, requesterContactId: mum._id, requestMessageId: `old${i}`, status: 'answered', expiresAt: new Date() });
  }
  const reply = await say(mumWa.bsuid, 'CHECK');
  assert.match(reply.bodySummary, /several times in the last hour/);
  assert.equal(await WelfareCheck.countDocuments({ status: 'pending' }), 0);
});

test('all contacts together can start at most the configured number of checks per student per hour', async () => {
  const amina = await student('Amina');
  const others = await saveContact(amina, 'Friend', await person('friend'));
  for (let i = 0; i < config.LIMITS.perStudentPerHour; i += 1) {
    await WelfareCheck.create({ userId: amina.user._id, requesterContactId: others._id, requestMessageId: `old${i}`, status: 'answered', expiresAt: new Date() });
  }
  const mumWa = await person('mum');
  await saveContact(amina, 'Mum', mumWa);
  const reply = await say(mumWa.bsuid, 'CHECK');
  assert.match(reply.bodySummary, /several safety checks in the last hour/);
  assert.equal(await WelfareCheck.countDocuments({ status: 'pending' }), 0);
});

test('a contact of several students picks one from a stored numbered list, or by name', async () => {
  const amina = await student('Amina');
  const bob = await student('Bob');
  const auntWa = await person('aunt');
  await saveContact(amina, 'Aunt', auntWa);
  await saveContact(bob, 'Aunt', auntWa);

  const list = await say(auntWa.bsuid, 'CHECK');
  assert.match(list.bodySummary, /Reply CHECK and a number: 1 .*, 2 /);
  const second = /2 (\w+) Test/.exec(list.bodySummary)[1];
  const reply = await say(auntWa.bsuid, 'CHECK 2');
  assert.match(reply.bodySummary, new RegExp(`We asked ${second}`));
  const pickedUser = second === 'Amina' ? amina : bob;
  assert.equal(await WelfareCheck.countDocuments({ userId: pickedUser.user._id, status: 'pending' }), 1);

  const other = second === 'Amina' ? bob : amina;
  const byName = await say(auntWa.bsuid, `check on ${other.user.firstName.toLowerCase()}`);
  assert.match(byName.bodySummary, new RegExp(`We asked ${other.user.firstName}`));
});

test('an expired list is not used', async () => {
  const amina = await student('Amina');
  const bob = await student('Bob');
  const auntWa = await person('aunt');
  await saveContact(amina, 'Aunt', auntWa);
  await saveContact(bob, 'Aunt', auntWa);
  await say(auntWa.bsuid, 'CHECK');
  await h.mongoose.model('WelfareChoice').updateMany({}, { $set: { expiresAt: new Date(Date.now() - 1000) } });
  const reply = await say(auntWa.bsuid, 'CHECK 1');
  assert.match(reply.bodySummary, /That list has expired/);
  assert.equal(await WelfareCheck.countDocuments({}), 0);
});
