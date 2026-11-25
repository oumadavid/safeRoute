// Every inbound message is tied to one WhatsAppIdentity: BSUID first, phone when WhatsApp shares it.
const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { startHarness, twilioInbound } = require('./helpers/harness');

let h;
let Identity;
let WhatsAppMessage;
before(async () => {
  h = await startHarness();
  Identity = h.mongoose.model('WhatsAppIdentity');
  WhatsAppMessage = h.mongoose.model('WhatsAppMessage');
});
after(async () => { await h.stop(); });
beforeEach(async () => { await h.reset(); });

test('a BSUID-only sender becomes one identity, and both rows point at it', async () => {
  await h.twilioMessage(twilioInbound({ sid: 'SMid1', from: 'KE.3690423947798358', bsuid: 'KE.3690423947798358', profileName: 'Amina' }));
  await h.settle();
  const people = await Identity.find().lean();
  assert.equal(people.length, 1);
  assert.equal(people[0].bsuid, 'KE.3690423947798358');
  assert.equal(people[0].phone, undefined);
  assert.equal(people[0].profileName, 'Amina');
  assert.ok(people[0].lastInboundAt instanceof Date);
  const rows = await WhatsAppMessage.find().lean();
  assert.equal(rows.length, 2);
  rows.forEach((r) => assert.equal(String(r.identityId), String(people[0]._id)));
});

test('ExternalUserId and a phone From give one identity with both', async () => {
  await h.twilioMessage(twilioInbound({ sid: 'SMid2', from: '+254712345678', bsuid: 'KE.111' }));
  const person = await Identity.findOne().lean();
  assert.equal(person.bsuid, 'KE.111');
  assert.equal(person.phone, '254712345678');
});

test('a phone that appears later is added to the BSUID identity', async () => {
  await h.twilioMessage(twilioInbound({ sid: 'SMid3a', from: 'KE.222', bsuid: 'KE.222' }));
  await h.twilioMessage(twilioInbound({ sid: 'SMid3b', from: '+254733333333', bsuid: 'KE.222' }));
  const people = await Identity.find().lean();
  assert.equal(people.length, 1);
  assert.equal(people[0].phone, '254733333333');
});

async function metaMessage(id, phone, name) {
  process.env.WHATSAPP_PROVIDER = 'meta';
  try {
    await h.metaWebhook({ object: 'whatsapp_business_account', entry: [{ changes: [{ value: {
      contacts: [{ wa_id: phone, profile: { name } }],
      messages: [{ from: phone, id, timestamp: '1760000000', type: 'text', text: { body: 'hi' } }],
    } }] }] });
  } finally {
    process.env.WHATSAPP_PROVIDER = 'twilio';
  }
}

test('a phone-only identity gains the BSUID when the same phone arrives with one', async () => {
  await metaMessage('wamid.id4', '254744444444', 'Meta Person');
  await h.twilioMessage(twilioInbound({ sid: 'SMid4', from: '+254744444444', bsuid: 'KE.444' }));
  const people = await Identity.find().lean();
  assert.equal(people.length, 1);
  assert.equal(people[0].phone, '254744444444');
  assert.equal(people[0].bsuid, 'KE.444');
  assert.equal(people[0].profileName, 'Test Person');
});

test('a phone already held by another identity is not copied onto a second one', async () => {
  await h.twilioMessage(twilioInbound({ sid: 'SMid5a', from: 'KE.4545', bsuid: 'KE.4545' }));
  await metaMessage('wamid.id5', '254745454545', 'Meta Person');
  await h.twilioMessage(twilioInbound({ sid: 'SMid5b', from: '+254745454545', bsuid: 'KE.4545' }));
  const byBsuid = await Identity.findOne({ bsuid: 'KE.4545' }).lean();
  const byPhone = await Identity.findOne({ phone: '254745454545' }).lean();
  assert.equal(await Identity.countDocuments(), 2);
  assert.equal(byBsuid.phone, undefined, 'the BSUID identity does not take a phone another identity holds');
  assert.notEqual(String(byBsuid._id), String(byPhone._id));
});

test('first messages from a new person racing each other create one identity', async () => {
  const sends = [1, 2, 3, 4].map((i) => h.twilioMessage(twilioInbound({ sid: `SMrace${i}`, from: 'KE.555', bsuid: 'KE.555' })));
  (await Promise.all(sends)).forEach((r) => assert.equal(r.status, 200));
  assert.equal(await Identity.countDocuments({ bsuid: 'KE.555' }), 1);
});

test('lastInboundAt moves forward with each message', async () => {
  await h.twilioMessage(twilioInbound({ sid: 'SMt1', from: 'KE.666', bsuid: 'KE.666' }));
  const first = (await Identity.findOne({ bsuid: 'KE.666' })).lastInboundAt;
  await new Promise((r) => setTimeout(r, 20));
  await h.twilioMessage(twilioInbound({ sid: 'SMt2', from: 'KE.666', bsuid: 'KE.666' }));
  const second = (await Identity.findOne({ bsuid: 'KE.666' })).lastInboundAt;
  assert.ok(second > first);
});
