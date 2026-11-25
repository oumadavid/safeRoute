// WhatsApp commands: opt-in and opt-out with a consent log, LINK codes, and rate limits on LINK.
const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { startHarness, twilioInbound } = require('./helpers/harness');

let h;
let Identity;
let WhatsAppMessage;
let LinkCode;
let Contact;
let User;
let linking;
let wording;
let commands;
before(async () => {
  h = await startHarness();
  Identity = h.mongoose.model('WhatsAppIdentity');
  WhatsAppMessage = h.mongoose.model('WhatsAppMessage');
  LinkCode = h.mongoose.model('WhatsAppLinkCode');
  Contact = h.mongoose.model('Contact');
  User = h.mongoose.model('User');
  linking = require('../services/whatsappLinking');
  wording = require('../services/whatsappWording');
  commands = require('../services/whatsappCommands');
});
after(async () => { await h.stop(); });
beforeEach(async () => { await h.reset(); });

let n = 0;
/** Send `body` from BSUID `bsuid` (and optional phone), wait for the reply, return it. */
async function say(bsuid, body, { phone, sid } = {}) {
  n += 1;
  const messageSid = sid || `SMcmd${n}`;
  const res = await h.twilioMessage(twilioInbound({ sid: messageSid, from: phone || bsuid, bsuid, body }));
  assert.equal(res.status, 200);
  await h.settle();
  return WhatsAppMessage.findOne({ replyToProviderId: messageSid }).lean();
}
const identityOf = (bsuid) => Identity.findOne({ bsuid }).lean();

test('parseCommand understands the command set and nothing else', () => {
  const p = (t) => commands.parseCommand(t);
  assert.deepEqual(p('LINK ABCD2345'), { type: 'link', code: 'ABCD2345' });
  assert.deepEqual(p('  link   abcd2345. '), { type: 'link', code: 'ABCD2345' });
  assert.deepEqual(p('LINK'), { type: 'link', code: '' });
  for (const t of ['JOIN', 'start', 'Start!']) assert.equal(p(t).type, 'opt_in');
  for (const t of ['STOP', 'unsubscribe', 'opt out', 'OPTOUT']) assert.equal(p(t).type, 'opt_out');
  assert.equal(p('help').type, 'help');
  for (const t of ['stop it please', 'join pig-spoken', 'hey', '', 'LINKS']) assert.equal(p(t).type, 'other');
});

test('START opts in with the exact terms, time and version; a second START changes nothing', async () => {
  const reply = await say('KE.100', 'START');
  assert.equal(reply.status, 'sent');
  assert.equal(reply.bodySummary, wording.replies.optedIn);
  const person = await identityOf('KE.100');
  assert.equal(person.optIn.status, 'opted_in');
  assert.equal(person.optIn.source, 'whatsapp');
  assert.equal(person.optIn.wording, wording.OPT_IN_TERMS);
  assert.equal(person.optIn.wordingVersion, wording.WORDING_VERSION);
  assert.equal(person.consentLog.length, 1);
  assert.equal(person.consentLog[0].action, 'opt_in');
  assert.ok(person.consentLog[0].at instanceof Date);

  const again = await say('KE.100', 'JOIN');
  assert.equal(again.bodySummary, wording.replies.alreadyOptedIn);
  assert.equal((await identityOf('KE.100')).consentLog.length, 1);
});

test('STOP opts out, confirms once, and then the person receives nothing until START', async () => {
  await say('KE.200', 'START');
  const stop = await say('KE.200', 'STOP');
  assert.equal(stop.status, 'sent');
  assert.equal(stop.kind, 'stop_confirmation');
  assert.equal(stop.bodySummary, wording.replies.optedOut);
  const person = await identityOf('KE.200');
  assert.equal(person.optIn.status, 'opted_out');
  assert.deepEqual(person.consentLog.map((e) => e.action), ['opt_in', 'opt_out']);

  for (const text of ['hey', 'HELP', 'LINK ABCD2345']) {
    const reply = await say('KE.200', text);
    assert.equal(reply.status, 'refused', `${text} gets no reply while opted out`);
    assert.equal(reply.error, 'opted_out');
  }
  const sendsBefore = h.http.calls.length;
  const start = await say('KE.200', 'START');
  assert.equal(start.status, 'sent');
  assert.equal(h.http.calls.length, sendsBefore + 1);
  assert.equal((await identityOf('KE.200')).optIn.status, 'opted_in');
});

test('UNSUBSCRIBE and OPT OUT work like STOP (the Sandbox keeps STOP for itself)', async () => {
  await say('KE.300', 'START');
  await say('KE.300', 'UNSUBSCRIBE');
  assert.equal((await identityOf('KE.300')).optIn.status, 'opted_out');
  await say('KE.300', 'START');
  await say('KE.300', 'opt out');
  assert.equal((await identityOf('KE.300')).optIn.status, 'opted_out');
});

test('a retried STOP webhook is logged once and confirmed once', async () => {
  await say('KE.400', 'START');
  const sends = h.http.calls.length;
  await say('KE.400', 'STOP', { sid: 'SMstopretry' });
  await say('KE.400', 'STOP', { sid: 'SMstopretry' });
  const person = await identityOf('KE.400');
  assert.deepEqual(person.consentLog.map((e) => e.action), ['opt_in', 'opt_out']);
  assert.equal(h.http.calls.length, sends + 1);
});

test('HELP and other text are answered without opting anyone in', async () => {
  assert.equal((await say('KE.500', 'HELP')).bodySummary, wording.replies.help);
  assert.equal((await say('KE.500', 'hello')).bodySummary, wording.replies.unknown);
  assert.equal((await identityOf('KE.500')).optIn.status, 'none');
});

test('LINK connects a user, opts them in, turns the setting on, and the code never works again', async () => {
  const { user } = await h.createUser({ firstName: 'Amina' });
  const { code } = await linking.issueCode({ purpose: 'user', userId: user._id });
  const reply = await say('KE.600', `LINK ${code}`, { phone: '+254711600600' });
  assert.equal(reply.status, 'sent');
  assert.equal(reply.bodySummary, wording.replies.linkedUser('Amina'));

  const person = await identityOf('KE.600');
  assert.equal(String(person.userId), String(user._id));
  assert.equal(person.optIn.status, 'opted_in');
  const fresh = await User.findById(user._id).lean();
  assert.equal(fresh.notificationSettings.whatsapp, true);
  assert.equal(fresh.phone, '+254711600600', 'phone filled in because WhatsApp shared it');
  assert.equal((await LinkCode.findOne({}).lean()).state, 'used');

  const reuse = await say('KE.601', `LINK ${code}`);
  assert.equal(reuse.bodySummary, wording.replies.linkRefused);
  assert.equal((await identityOf('KE.601')).userId, undefined);
});

test('a retried LINK webhook gives the same result and does not count as a failure', async () => {
  const { user } = await h.createUser();
  const { code } = await linking.issueCode({ purpose: 'user', userId: user._id });
  const first = await say('KE.650', `LINK ${code}`, { sid: 'SMlinkretry' });
  await WhatsAppMessage.deleteMany({ replyToProviderId: 'SMlinkretry' }); // as if the reply claim was lost
  const second = await say('KE.650', `LINK ${code}`, { sid: 'SMlinkretry' });
  assert.equal(second.bodySummary, first.bodySummary);
  assert.equal(await h.mongoose.model('WhatsAppLinkAttempt').countDocuments(), 0);
});

test('expired, revoked and malformed codes get the same generic refusal', async () => {
  const { user } = await h.createUser();
  const expired = await linking.issueCode({ purpose: 'user', userId: user._id, now: new Date(Date.now() - 16 * 60 * 1000) });
  const revoked = await linking.issueCode({ purpose: 'user', userId: user._id });
  await linking.issueCode({ purpose: 'user', userId: user._id }); // revokes `revoked`
  const texts = [`LINK ${expired.code}`, `LINK ${revoked.code}`, 'LINK 12', 'LINK'];
  for (const [i, text] of texts.entries()) {
    const reply = await say(`KE.70${i}`, text);
    assert.equal(reply.bodySummary, wording.replies.linkRefused, text);
  }
  assert.equal(await Identity.countDocuments({ userId: { $exists: true } }), 0);
});

test('LINK connects a contact to the student who invited them', async () => {
  const { user } = await h.createUser({ firstName: 'Brian' });
  const contact = await Contact.create({ userId: String(user._id), name: 'Mum', phone: '+254722000000' });
  const { code } = await linking.issueCode({ purpose: 'contact', userId: user._id, contactId: contact._id });
  const reply = await say('KE.800', `LINK ${code}`);
  assert.equal(reply.bodySummary, wording.replies.linkedContact('Brian'));
  const person = await identityOf('KE.800');
  const saved = await Contact.findById(contact._id).lean();
  assert.equal(String(saved.whatsAppIdentityId), String(person._id));
  assert.ok(saved.whatsAppLinkedAt instanceof Date);
  assert.equal(person.optIn.status, 'opted_in');
  assert.equal(person.userId, undefined, 'a contact is not linked as the student');
});

test('linking a second WhatsApp to the same user moves the link', async () => {
  const { user } = await h.createUser();
  await say('KE.900', `LINK ${(await linking.issueCode({ purpose: 'user', userId: user._id })).code}`);
  await say('KE.901', `LINK ${(await linking.issueCode({ purpose: 'user', userId: user._id })).code}`);
  assert.equal((await identityOf('KE.900')).userId, undefined);
  assert.equal(String((await identityOf('KE.901')).userId), String(user._id));
});

test('STOP from a linked user turns their WhatsApp setting off', async () => {
  const { user } = await h.createUser();
  await say('KE.950', `LINK ${(await linking.issueCode({ purpose: 'user', userId: user._id })).code}`);
  await say('KE.950', 'STOP');
  assert.equal((await User.findById(user._id).lean()).notificationSettings.whatsapp, false);
});

test('rate limit: after 5 wrong codes, even a valid code is refused for that sender, with the same words', async () => {
  const { user } = await h.createUser();
  for (let i = 0; i < 5; i += 1) {
    assert.equal((await say('KE.1000', 'LINK WRONGCD2')).bodySummary, wording.replies.linkRefused);
  }
  const { code } = await linking.issueCode({ purpose: 'user', userId: user._id });
  const blocked = await say('KE.1000', `LINK ${code}`);
  assert.equal(blocked.bodySummary, wording.replies.linkRefused, 'limited refusal looks like any other');
  assert.equal((await identityOf('KE.1000')).userId, undefined);
  assert.equal((await LinkCode.findOne({ state: 'open' }).lean()) !== null, true, 'the valid code was not spent');

  // Another sender is not affected and can still use the code.
  const other = await say('KE.1001', `LINK ${code}`);
  assert.equal(other.bodySummary, wording.replies.linkedUser('Amina'));
});

test('rate limit: the sending address is limited too, whatever BSUID it claims', async () => {
  for (let i = 0; i < 5; i += 1) await say(`KE.110${i}`, 'LINK WRONGCD2', { phone: '+254799999999' });
  const { user } = await h.createUser();
  const { code } = await linking.issueCode({ purpose: 'user', userId: user._id });
  const blocked = await say('KE.1199', `LINK ${code}`, { phone: '+254799999999' });
  assert.equal(blocked.bodySummary, wording.replies.linkRefused);
});

test('rate limit: a global cap stops guessing spread across many senders', async () => {
  const saved = linking.LIMITS.global;
  linking.LIMITS.global = 3;
  try {
    for (let i = 0; i < 3; i += 1) await say(`KE.120${i}`, 'LINK WRONGCD2');
    const { user } = await h.createUser();
    const { code } = await linking.issueCode({ purpose: 'user', userId: user._id });
    assert.equal((await say('KE.1299', `LINK ${code}`)).bodySummary, wording.replies.linkRefused);
  } finally {
    linking.LIMITS.global = saved;
  }
});

test('issuing codes is limited per user', async () => {
  const { user } = await h.createUser();
  for (let i = 0; i < 10; i += 1) await linking.issueCode({ purpose: 'user', userId: user._id });
  await assert.rejects(linking.issueCode({ purpose: 'user', userId: user._id }), linking.LinkIssueLimitError);
});

test('every reply fits the message log', () => {
  const r = wording.replies;
  for (const text of [r.help, r.unknown, r.optedIn, r.alreadyOptedIn, r.optedOut, r.linkRefused, r.linkedUser('A'.repeat(50)), r.linkedContact('A'.repeat(50))]) {
    assert.ok(text.length <= 400, text);
  }
});
