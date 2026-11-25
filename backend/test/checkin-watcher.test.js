// The check-in watcher: reminders and the expiry alert are sent once per check-in, even when two
// runs (or two API instances) overlap. SMS and email behave as before.
const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { startHarness } = require('./helpers/harness');

let h;
let Checkin;
let Contact;
let watcher;
let emailService;
const emails = [];
before(async () => {
  h = await startHarness();
  Checkin = h.mongoose.model('Checkin');
  Contact = h.mongoose.model('Contact');
  watcher = require('../services/checkinWatcher');
  emailService = require('../services/emailService');
  emailService.sendCheckinExpiredAlert = async (to) => { emails.push(to); };
});
after(async () => { await h.stop(); });
beforeEach(async () => { await h.reset(); emails.length = 0; });

async function checkinFor(user, { minutesLeft, contacts }) {
  const now = Date.now();
  return Checkin.create({
    userId: String(user._id),
    locationString: 'Gate B',
    duration: 30,
    startTime: new Date(now - 30 * 60000),
    endTime: new Date(now + minutesLeft * 60000),
    contactsNotified: contacts.map((c) => c._id),
    status: 'active',
  });
}

const smsCalls = () => h.http.calls.filter((c) => c.provider === 'sms');
const waitFor = async (fn, ms = 3000) => {
  const end = Date.now() + ms;
  while (Date.now() < end) { if (fn()) return; await new Promise((r) => setTimeout(r, 20)); }
};

test('an expired check-in alerts each contact by SMS and email once, even with overlapping runs', async () => {
  const { user } = await h.createUser({ firstName: 'Amina', lastName: 'Test' });
  const mum = await Contact.create({ userId: String(user._id), name: 'Mum', phone: '+254722000001', email: 'mum@example.test' });
  const dad = await Contact.create({ userId: String(user._id), name: 'Dad', phone: '+254722000002' });
  const checkin = await checkinFor(user, { minutesLeft: -1, contacts: [mum, dad] });

  await Promise.all([watcher.runOnce(), watcher.runOnce(), watcher.runOnce()]);
  await waitFor(() => smsCalls().length >= 2 && emails.length >= 1);
  await new Promise((r) => setTimeout(r, 100));

  assert.deepEqual(smsCalls().map((c) => c.to).sort(), ['+254722000001', '+254722000002']);
  assert.match(smsCalls()[0].body, /Amina Test missed their safety check-in/);
  assert.deepEqual(emails, ['mum@example.test']);
  const saved = await Checkin.findById(checkin._id).lean();
  assert.equal(saved.status, 'expired');
  assert.ok(saved.expiredAt instanceof Date);

  await watcher.runOnce();
  await new Promise((r) => setTimeout(r, 100));
  assert.equal(smsCalls().length, 2, 'a later run sends nothing more');
});

test('a check-in that has not ended is left alone; one ending soon gets a single reminder', async () => {
  const { user } = await h.createUser();
  const mum = await Contact.create({ userId: String(user._id), name: 'Mum', phone: '+254722000003' });
  const later = await checkinFor(user, { minutesLeft: 60, contacts: [mum] });
  const soon = await Checkin.create({
    userId: String(user._id), locationString: 'x', duration: 15,
    endTime: new Date(Date.now() + 5 * 60000), contactsNotified: [mum._id], status: 'active',
  });
  await Promise.all([watcher.runOnce(), watcher.runOnce()]);
  assert.equal((await Checkin.findById(later._id)).status, 'active');
  assert.equal((await Checkin.findById(soon._id)).reminderSent, true);
  const notes = await h.mongoose.model('Notification').countDocuments({ type: 'checkin_reminder' });
  assert.equal(notes, 1, 'one reminder despite two runs');
  assert.equal(smsCalls().length, 0);
});
