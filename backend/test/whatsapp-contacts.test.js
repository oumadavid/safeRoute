// Contacts on WhatsApp: invite with a 7-day code, see who linked, unlink, and SMS/email unchanged.
const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { startHarness, twilioInbound } = require('./helpers/harness');

let h;
let Contact;
let Identity;
let whatsappContacts;
let wording;
before(async () => {
  h = await startHarness();
  Contact = h.mongoose.model('Contact');
  Identity = h.mongoose.model('WhatsAppIdentity');
  whatsappContacts = require('../services/whatsappContacts');
  wording = require('../services/whatsappWording');
});
after(async () => { await h.stop(); });
beforeEach(async () => { await h.reset(); });

let n = 0;
async function say(bsuid, body, profileName = 'Mama Amina') {
  n += 1;
  const sid = `SMcon${n}`;
  await h.twilioMessage(twilioInbound({ sid, from: bsuid, bsuid, body, profileName }));
  await h.settle();
  return h.mongoose.model('WhatsAppMessage').findOne({ replyToProviderId: sid }).lean();
}

async function studentWithContact() {
  const student = await h.createUser({ firstName: 'Amina' });
  const created = await h.api().post('/api/contacts').set(student.auth).send({ name: 'Mum', phone: '0722000000' });
  assert.equal(created.status, 201);
  return { ...student, contactId: created.body._id };
}
const listed = async (auth) => (await h.api().get('/api/contacts').set(auth)).body[0].whatsapp;

test('a new contact shows as not invited', async () => {
  const { auth } = await studentWithContact();
  assert.deepEqual(await listed(auth), { status: 'not_invited', displayName: null, linkedAt: null, inviteExpiresAt: null });
});

test('an invite is a 7-day code with a message to forward; the list shows it as invited', async () => {
  const { auth, contactId } = await studentWithContact();
  const res = await h.api().post(`/api/contacts/${contactId}/whatsapp-invite`).set(auth);
  assert.equal(res.status, 201);
  assert.equal(res.body.command, `LINK ${res.body.code}`);
  const days = (new Date(res.body.expiresAt) - Date.now()) / 86400000;
  assert.ok(days > 6.9 && days <= 7, `expires in ${days} days`);
  assert.ok(res.body.shareText.includes(res.body.command));
  assert.ok(res.body.shareText.includes('Amina'));
  assert.ok(res.body.shareText.includes(wording.OPT_IN_TERMS));
  const status = await listed(auth);
  assert.equal(status.status, 'invited');
  assert.ok(status.inviteExpiresAt);
});

test('only the owner can invite or unlink a contact', async () => {
  const { contactId } = await studentWithContact();
  const stranger = await h.createUser();
  assert.equal((await h.api().post(`/api/contacts/${contactId}/whatsapp-invite`).set(stranger.auth)).status, 404);
  assert.equal((await h.api().delete(`/api/contacts/${contactId}/whatsapp`).set(stranger.auth)).status, 404);
  assert.equal((await h.api().post('/api/contacts/not-an-id/whatsapp-invite').set(stranger.auth)).status, 404);
});

test('when the contact sends the code, the student sees it linked with the WhatsApp name', async () => {
  const { auth, contactId } = await studentWithContact();
  const { body: invite } = await h.api().post(`/api/contacts/${contactId}/whatsapp-invite`).set(auth);
  const reply = await say('KE.3000', invite.command, 'Mama Amina');
  assert.equal(reply.bodySummary, wording.replies.linkedContact('Amina'));
  const status = await listed(auth);
  assert.equal(status.status, 'linked');
  assert.equal(status.displayName, 'Mama Amina');
  assert.ok(status.linkedAt);
  assert.equal(status.inviteExpiresAt, null);
});

test('a contact who sends STOP shows as opted out', async () => {
  const { auth, contactId } = await studentWithContact();
  const { body: invite } = await h.api().post(`/api/contacts/${contactId}/whatsapp-invite`).set(auth);
  await say('KE.3100', invite.command);
  await say('KE.3100', 'UNSUBSCRIBE');
  assert.equal((await listed(auth)).status, 'opted_out');
});

test('unlinking drops the link; the used code cannot link again', async () => {
  const { auth, contactId } = await studentWithContact();
  const { body: invite } = await h.api().post(`/api/contacts/${contactId}/whatsapp-invite`).set(auth);
  await say('KE.3200', invite.command);
  const res = await h.api().delete(`/api/contacts/${contactId}/whatsapp`).set(auth);
  assert.equal(res.status, 200);
  assert.equal(res.body.whatsapp.status, 'not_invited');
  assert.equal((await Contact.findById(contactId).lean()).whatsAppIdentityId, undefined);
  assert.ok(await Identity.findOne({ bsuid: 'KE.3200' }), 'the WhatsApp person and their consent remain');

  const again = await say('KE.3200', invite.command);
  assert.equal(again.bodySummary, wording.replies.linkRefused);
  assert.equal((await listed(auth)).status, 'not_invited');
});

test('a new invite revokes the previous one', async () => {
  const { auth, contactId } = await studentWithContact();
  const { body: first } = await h.api().post(`/api/contacts/${contactId}/whatsapp-invite`).set(auth);
  await h.api().post(`/api/contacts/${contactId}/whatsapp-invite`).set(auth);
  assert.equal((await say('KE.3300', first.command)).bodySummary, wording.replies.linkRefused);
});

test('deleting the contact revokes its invite', async () => {
  const { auth, contactId } = await studentWithContact();
  const { body: invite } = await h.api().post(`/api/contacts/${contactId}/whatsapp-invite`).set(auth);
  await h.api().delete(`/api/contacts/${contactId}`).set(auth);
  assert.equal((await say('KE.3400', invite.command)).bodySummary, wording.replies.linkRefused);
});

test('changing the contact phone drops the WhatsApp link', async () => {
  const { auth, contactId } = await studentWithContact();
  const { body: invite } = await h.api().post(`/api/contacts/${contactId}/whatsapp-invite`).set(auth);
  await say('KE.3500', invite.command);
  await h.api().put(`/api/contacts/${contactId}`).set(auth).send({ name: 'Mum' });
  assert.equal((await listed(auth)).status, 'linked', 'a name change keeps the link');
  await h.api().put(`/api/contacts/${contactId}`).set(auth).send({ phone: '0733000000' });
  assert.equal((await listed(auth)).status, 'not_invited');
});

test('contactChannels: WhatsApp only when linked and opted in; SMS and email as before', async () => {
  const { auth, contactId } = await studentWithContact();
  let contact = await Contact.findById(contactId).lean();
  assert.deepEqual(await whatsappContacts.contactChannels(contact), { whatsapp: false, sms: true, email: false });
  const { body: invite } = await h.api().post(`/api/contacts/${contactId}/whatsapp-invite`).set(auth);
  await say('KE.3600', invite.command);
  contact = await Contact.findById(contactId).lean();
  assert.deepEqual(await whatsappContacts.contactChannels(contact), { whatsapp: true, sms: true, email: false });
  await say('KE.3600', 'UNSUBSCRIBE');
  assert.equal((await whatsappContacts.contactChannels(contact)).whatsapp, false);
});

test('SOS still goes to a WhatsApp-linked contact by SMS, and also on WhatsApp (Sprint 4)', async () => {
  const { auth, contactId } = await studentWithContact();
  const { body: invite } = await h.api().post(`/api/contacts/${contactId}/whatsapp-invite`).set(auth);
  await say('KE.3700', invite.command);
  h.http.calls.length = 0;

  const res = await h.api().post('/api/emergency/sos').set(auth).send({ additionalInfo: 'test' });
  assert.equal(res.status, 201);
  const end = Date.now() + 5000;
  while (Date.now() < end && !h.http.calls.some((c) => c.provider === 'sms')) await new Promise((r) => setTimeout(r, 25));
  const sms = h.http.calls.filter((c) => c.provider === 'sms');
  assert.equal(sms.length, 1);
  assert.equal(sms[0].to, '+254722000000');
  const end2 = Date.now() + 5000;
  while (Date.now() < end2 && !h.http.calls.some((c) => c.provider === 'twilio')) await new Promise((r) => setTimeout(r, 25));
  const wa = h.http.calls.filter((c) => c.provider === 'twilio');
  assert.equal(wa.length, 1);
  assert.match(wa[0].body, /SOS: Amina/);
});
