// Contacts answer alerts they received: ON MY WAY, REACHED, SECURITY, with a stored numbered list
// when they have more than one open alert.
const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { startHarness, twilioInbound } = require('./helpers/harness');

let h;
let Checkin;
let Contact;
let Identity;
let Note;
let SosNote;
let Response;
let Choice;
let WhatsAppMessage;
let watcher;
let replies;
before(async () => {
  h = await startHarness();
  Checkin = h.mongoose.model('Checkin');
  Contact = h.mongoose.model('Contact');
  Identity = h.mongoose.model('WhatsAppIdentity');
  Note = h.mongoose.model('CheckinNotification');
  SosNote = h.mongoose.model('SosNotification');
  Response = h.mongoose.model('ContactResponse');
  Choice = h.mongoose.model('WhatsAppReplyChoice');
  WhatsAppMessage = h.mongoose.model('WhatsAppMessage');
  watcher = require('../services/checkinWatcher');
  replies = require('../services/contactReplies');
  require('../services/emailService').sendCheckinExpiredAlert = async () => {};
});
after(async () => { await h.stop(); });
beforeEach(async () => { await h.reset(); });

const waitFor = async (fn, ms = 5000) => {
  const end = Date.now() + ms;
  while (Date.now() < end) { if (await fn()) return; await new Promise((r) => setTimeout(r, 20)); }
  throw new Error('timed out waiting');
};
const quiet = () => waitFor(async () => (await Note.countDocuments({ status: 'pending' })) === 0
  && (await SosNote.countDocuments({ status: 'pending' })) === 0
  && (await WhatsAppMessage.countDocuments({ status: 'pending' })) === 0);

let n = 0;
async function say(bsuid, body, { sid } = {}) {
  n += 1;
  const messageSid = sid || `SMrep${n}`;
  await h.twilioMessage(twilioInbound({ sid: messageSid, from: bsuid, bsuid, body }));
  await h.settle();
  return WhatsAppMessage.findOne({ replyToProviderId: messageSid }).lean();
}

/** A WhatsApp person (opted in, has messaged recently). */
const person = async (tag) => Identity.create({ provider: 'twilio', bsuid: `KE.${tag}${++n}`, optIn: { status: 'opted_in' }, lastInboundAt: new Date() });

/** A student whose contact is `identity` (or SMS-only when null). */
async function studentWith(identity, firstName = 'Amina') {
  const student = await h.createUser({ firstName, lastName: 'Test' });
  const contact = await Contact.create({ userId: String(student.user._id), name: 'Mum', phone: '+254722000001', ...(identity ? { whatsAppIdentityId: identity._id } : {}) });
  return { ...student, contact };
}

/** Start a check-in for `s` and let it expire, so its contacts get the missed check-in alert. */
async function missed(s) {
  const res = await h.api().post('/api/checkins/start').set(s.auth).send({ location: 'Hostel', duration: 10, contactsNotified: [s.contact._id] });
  await waitFor(async () => (await Note.countDocuments({ checkinId: res.body._id, event: 'started' })) === 1);
  await Checkin.updateOne({ _id: res.body._id }, { $set: { endTime: new Date(Date.now() - 1000) } });
  await watcher.runOnce();
  await waitFor(async () => (await Note.countDocuments({ checkinId: res.body._id, event: 'not_arrived' })) === 1);
  await quiet();
  return res.body._id;
}

test('parseReply understands the replies and an optional number', () => {
  const p = replies.parseReply;
  assert.deepEqual(p('on my way'), { response: 'on_my_way', choice: null });
  assert.deepEqual(p('OMW'), { response: 'on_my_way', choice: null });
  assert.deepEqual(p('I reached them.'), { response: 'reached', choice: null });
  assert.deepEqual(p('REACHED 2'), { response: 'reached', choice: 2 });
  assert.deepEqual(p('call security'), { response: 'call_security', choice: null });
  assert.deepEqual(p('SECURITY 1'), { response: 'call_security', choice: 1 });
  for (const t of ['reach', 'ON MY', 'security now please', 'ARRIVED', '']) assert.equal(p(t), null, t);
});

test('a contact who received the missed check-in alert can answer it, once per message', async () => {
  const mum = await person('mum');
  const s = await studentWith(mum);
  const checkinId = await missed(s);
  const reply = await say(mum.bsuid, 'ON MY WAY', { sid: 'SMomw' });
  assert.match(reply.bodySummary, /We told Amina you are on your way/);
  await say(mum.bsuid, 'ON MY WAY', { sid: 'SMomw' }); // retried webhook
  const rows = await Response.find().lean();
  assert.equal(rows.length, 1);
  assert.deepEqual([rows[0].targetType, String(rows[0].targetId), rows[0].response, rows[0].contactName], ['checkin', String(checkinId), 'on_my_way', 'Mum']);
});

test('a contact can answer an SOS they received on WhatsApp', async () => {
  const mum = await person('mum');
  const s = await studentWith(mum);
  const res = await h.api().post('/api/emergency/sos').set(s.auth).send({ additionalInfo: 'x' });
  await waitFor(async () => (await SosNote.countDocuments({ status: 'sent' })) === 1);
  await say(mum.bsuid, 'REACHED');
  const row = await Response.findOne().lean();
  assert.deepEqual([row.targetType, String(row.targetId), row.response], ['sos', String(res.body.incident._id), 'reached']);
});

test('only a contact who actually received the alert can answer it', async () => {
  // Mum's window was closed when the alert went out, so it was refused: she never received it.
  const mum = await Identity.create({ provider: 'twilio', bsuid: 'KE.closed', optIn: { status: 'opted_in' }, lastInboundAt: new Date(Date.now() - 30 * 3600000) });
  const s = await studentWith(mum);
  await missed(s);
  assert.equal((await Note.findOne({ event: 'not_arrived' }).lean()).status, 'refused');
  assert.match((await say(mum.bsuid, 'REACHED')).bodySummary, /no open alert/);

  // Someone else's contact, and a stranger, cannot answer it either.
  const otherMum = await person('other');
  await studentWith(otherMum, 'Brian');
  assert.match((await say(otherMum.bsuid, 'REACHED')).bodySummary, /no open alert/);
  assert.match((await say('KE.stranger', 'REACHED')).bodySummary, /no open alert/);
  assert.equal(await Response.countDocuments(), 0);
});

test('with two open alerts the contact is asked; the number refers to the stored list, even after a newer alert', async () => {
  const mum = await person('mum');
  const amina = await studentWith(mum, 'Amina');
  const brian = await studentWith(mum, 'Brian');
  const aminaCheckin = await missed(amina);
  const brianCheckin = await missed(brian);

  const ask = await say(mum.bsuid, 'REACHED');
  assert.match(ask.bodySummary, /Reply REACHED and a number: 1 Brian \(missed check-in\), 2 Amina \(missed check-in\)/);
  assert.equal(await Response.countDocuments(), 0, 'nothing applied while asking');

  // A newer alert arrives before Mum answers; the numbers must not shift.
  const carol = await studentWith(mum, 'Carol');
  await missed(carol);

  await say(mum.bsuid, 'REACHED 2');
  const row = await Response.findOne().lean();
  assert.equal(String(row.targetId), String(aminaCheckin), '2 is still Amina from the stored list');
  assert.notEqual(String(row.targetId), String(brianCheckin));
});

test('an expired list, or a closed alert, is not applied', async () => {
  const mum = await person('mum');
  const amina = await studentWith(mum, 'Amina');
  const brian = await studentWith(mum, 'Brian');
  const aminaCheckin = await missed(amina);
  await missed(brian);
  await say(mum.bsuid, 'REACHED');

  await Checkin.updateOne({ _id: aminaCheckin }, { $set: { status: 'completed', endReason: 'arrived_late' } });
  assert.match((await say(mum.bsuid, 'REACHED 2')).bodySummary, /Amina \(missed check-in\) is already closed/);

  await Choice.updateOne({}, { $set: { expiresAt: new Date(Date.now() - 1000) } });
  assert.match((await say(mum.bsuid, 'REACHED 1')).bodySummary, /list has expired/);
  assert.equal(await Response.countDocuments(), 0);
});

test('a number without a list asks again; a reply with no open alert changes nothing', async () => {
  const mum = await person('mum');
  await studentWith(mum);
  assert.match((await say(mum.bsuid, 'REACHED 1')).bodySummary, /list has expired/);
  assert.match((await say(mum.bsuid, 'ON MY WAY')).bodySummary, /no open alert/);
  assert.equal(await Response.countDocuments(), 0);
});
