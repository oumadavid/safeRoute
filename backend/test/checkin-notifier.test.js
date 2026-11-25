// WhatsApp messages to check-in contacts: one per (check-in, contact, event), through the outbound
// rules, with provider status callbacks recorded and crashes between claim and send handled.
const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { startHarness } = require('./helpers/harness');

let h;
let Checkin;
let Contact;
let Identity;
let Note;
let notifier;
before(async () => {
  h = await startHarness();
  Checkin = h.mongoose.model('Checkin');
  Contact = h.mongoose.model('Contact');
  Identity = h.mongoose.model('WhatsAppIdentity');
  Note = h.mongoose.model('CheckinNotification');
  notifier = require('../services/checkinNotifier');
});
after(async () => { await h.stop(); });
beforeEach(async () => {
  await h.reset();
  delete process.env.TWILIO_CONTENT_SID_WALK_STARTED;
});

const HOUR = 3600000;
const vars = { studentName: 'Amina', place: 'Hostel', deadline: '18:30' };

async function setup({ linked = true, optIn = 'opted_in', lastInboundAgoMs = HOUR } = {}) {
  const { user } = await h.createUser();
  let identity = null;
  if (linked) {
    identity = await Identity.create({
      provider: 'twilio', bsuid: `KE.${Math.floor(Math.random() * 1e9)}`,
      optIn: { status: optIn }, lastInboundAt: new Date(Date.now() - lastInboundAgoMs),
    });
  }
  const contact = await Contact.create({
    userId: String(user._id), name: 'Mum', phone: '+254722000000',
    ...(identity ? { whatsAppIdentityId: identity._id } : {}),
  });
  const checkin = await Checkin.create({
    userId: String(user._id), duration: 20, endTime: new Date(Date.now() + 20 * 60000), contactsNotified: [contact._id],
  });
  return { user, identity, contact, checkin };
}

const notify = (checkin, contact, event = 'started') => notifier.notifyContacts({ checkin, contacts: [contact], event, vars });

test('a linked, opted-in contact inside their window gets the free-form message', async () => {
  const { checkin, contact, identity } = await setup();
  const [result] = await notify(checkin, contact);
  assert.equal(result.status, 'sent');
  assert.equal(h.http.calls.length, 1);
  assert.equal(h.http.calls[0].to, `whatsapp:${identity.bsuid}`);
  assert.match(h.http.calls[0].body, /Amina started walking to Hostel and expects to arrive by 18:30/);
  const row = await Note.findOne().lean();
  assert.equal(row.status, 'sent');
  assert.match(row.providerId, /^SMtest/);
});

test('outside the window with no template the message is refused and recorded', async () => {
  const { checkin, contact } = await setup({ lastInboundAgoMs: 30 * HOUR });
  const [result] = await notify(checkin, contact);
  assert.equal(result.status, 'refused');
  assert.equal(result.reason, 'outside_window');
  assert.equal(h.http.calls.length, 0);
  assert.equal((await Note.findOne().lean()).reason, 'outside_window');
});

test('an approved template is used when configured, even outside the window', async () => {
  process.env.TWILIO_CONTENT_SID_WALK_STARTED = 'HXwalk';
  const { checkin, contact } = await setup({ lastInboundAgoMs: 30 * HOUR });
  const [result] = await notify(checkin, contact);
  assert.equal(result.status, 'sent');
  assert.equal(h.http.calls[0].contentSid, 'HXwalk');
  assert.deepEqual(JSON.parse(h.http.calls[0].contentVariables), { 1: 'Amina', 2: 'Hostel', 3: '18:30' });
});

test('not linked, not opted in, or opted out: refused with the reason, nothing sent', async () => {
  for (const [opts, reason] of [[{ linked: false }, 'not_linked'], [{ optIn: 'none' }, 'not_opted_in'], [{ optIn: 'opted_out' }, 'opted_out']]) {
    const { checkin, contact } = await setup(opts);
    const [result] = await notify(checkin, contact);
    assert.equal(result.reason, reason);
  }
  assert.equal(h.http.calls.length, 0);
});

test('the same event to the same contact is sent once, even when calls overlap', async () => {
  const { checkin, contact } = await setup();
  const results = await Promise.all([1, 2, 3].map(() => notify(checkin, contact)));
  assert.equal(h.http.calls.length, 1);
  assert.equal(await Note.countDocuments(), 1);
  assert.equal(results.flat().filter((r) => r.status === 'already_sent').length, 2);
  // A different event is its own message.
  await notify(checkin, contact, 'arrived');
  assert.equal(h.http.calls.length, 2);
});

test('provider status callbacks update the notification, forward only, and record a later failure', async () => {
  const { checkin, contact } = await setup();
  await notify(checkin, contact);
  const { providerId } = await Note.findOne().lean();
  const status = async (s, extra = {}) => {
    await h.twilioStatus({ MessageSid: providerId, MessageStatus: s, AccountSid: 'ACtest', ...extra });
    return (await Note.findOne().lean());
  };
  assert.equal((await status('delivered')).status, 'delivered');
  assert.equal((await status('sent')).status, 'delivered');
  const failed = await status('undelivered', { ErrorCode: '63016' });
  assert.equal(failed.status, 'failed');
  assert.match(failed.reason, /63016/);
  assert.equal((await status('read')).status, 'failed', 'failed stays failed');
});

test('a notification left pending by a crash is marked interrupted, not re-sent', async () => {
  const { checkin, contact } = await setup();
  const stale = await Note.create({ checkinId: checkin._id, contactId: contact._id, userId: String(checkin.userId), event: 'not_arrived', status: 'pending' });
  await Note.collection.updateOne({ _id: stale._id }, { $set: { updatedAt: new Date(Date.now() - 11 * 60000) } });
  const fresh = await Note.create({ checkinId: checkin._id, contactId: contact._id, userId: String(checkin.userId), event: 'started', status: 'pending' });

  await require('../services/checkinWatcher').runOnce();
  assert.equal((await Note.findById(stale._id)).status, 'failed');
  assert.equal((await Note.findById(stale._id)).reason, 'interrupted');
  assert.equal((await Note.findById(fresh._id)).status, 'pending', 'a recent claim is left alone');
  // And the claim still blocks a second send of the same alert.
  await notify(checkin, contact, 'not_arrived');
  assert.equal(h.http.calls.length, 0);
});

test('predict says how a contact would be reached, without sending', async () => {
  const ok = await setup();
  assert.deepEqual(await notifier.predict(ok.contact, 'started'), { ok: true });
  const closed = await setup({ lastInboundAgoMs: 30 * HOUR });
  assert.deepEqual(await notifier.predict(closed.contact, 'started'), { ok: false, reason: 'outside_window' });
  assert.equal(h.http.calls.length, 0);
});
