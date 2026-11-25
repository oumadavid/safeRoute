// Sprint 1 channel behaviour through the real app: signatures, one row per provider event,
// replies after the webhook answers, forward-only statuses, and BSUID senders.
const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { startHarness, twilioInbound } = require('./helpers/harness');

let h;
let WhatsAppMessage;
before(async () => {
  h = await startHarness();
  WhatsAppMessage = h.mongoose.model('WhatsAppMessage');
});
after(async () => { await h.stop(); });
beforeEach(async () => { await h.reset(); });

const rowsFor = (sid) => WhatsAppMessage.find({ $or: [{ providerId: sid }, { replyToProviderId: sid }] }).lean();

test('Twilio: unsigned and badly signed requests get 403 and store nothing', async () => {
  const msg = twilioInbound({ sid: 'SMunsigned' });
  assert.equal((await h.twilioMessage(msg, { sign: false })).status, 403);
  const tampered = await h.api().post('/api/whatsapp/twilio/webhook')
    .set('Content-Type', 'application/x-www-form-urlencoded')
    .set('X-Twilio-Signature', 'AAAAAAAAAAAAAAAAAAAAAAAAAAA=')
    .send(new URLSearchParams(Object.entries(msg).filter(([, v]) => v !== undefined)).toString());
  assert.equal(tampered.status, 403);
  assert.equal(await WhatsAppMessage.countDocuments(), 0);
});

test('Twilio: one message gives one inbound row, one reply row, one send, after the webhook answers', async () => {
  const msg = twilioInbound({ sid: 'SMone', from: '+254712345678' });
  const res = await h.twilioMessage(msg);
  assert.equal(res.status, 200);
  assert.match(res.text, /<Response>/);
  await h.settle();
  const rows = await rowsFor('SMone');
  assert.equal(rows.filter((r) => r.direction === 'inbound').length, 1);
  assert.equal(rows.filter((r) => r.direction === 'outbound').length, 1);
  assert.equal(h.http.calls.filter((c) => c.provider === 'twilio').length, 1);
  assert.equal(h.http.calls[0].to, 'whatsapp:+254712345678');
  assert.equal(rows.find((r) => r.direction === 'inbound').phone, '254712345678');
});

test('Twilio: a repeated MessageSid, even three at once, adds no rows and no sends', async () => {
  const msg = twilioInbound({ sid: 'SMdup' });
  await h.twilioMessage(msg);
  await h.settle();
  const again = await Promise.all([1, 2, 3].map(() => h.twilioMessage(msg)));
  again.forEach((r) => assert.equal(r.status, 200));
  await h.settle();
  assert.equal((await rowsFor('SMdup')).length, 2);
  assert.equal(h.http.calls.length, 1);
});

test('Twilio: a slow provider does not delay the webhook answer', async () => {
  h.http.control.delayMs.set('whatsapp:+254700000555', 1500);
  const started = Date.now();
  const res = await h.twilioMessage(twilioInbound({ sid: 'SMslow', from: '+254700000555' }));
  assert.equal(res.status, 200);
  assert.ok(Date.now() - started < 1000, 'webhook answered before the send finished');
  await h.settle();
  assert.equal((await WhatsAppMessage.findOne({ replyToProviderId: 'SMslow' })).status, 'sent');
});

test('Twilio: a failed send marks the reply failed with the provider error and no token', async () => {
  h.http.control.failTo.add('whatsapp:+254700000999');
  await h.twilioMessage(twilioInbound({ sid: 'SMfail', from: '+254700000999' }));
  await h.settle();
  const row = await WhatsAppMessage.findOne({ replyToProviderId: 'SMfail' });
  assert.equal(row.status, 'failed');
  assert.match(row.error, /^Twilio 400: Test: not joined \[code 63015\]/);
  assert.ok(!row.error.includes(process.env.TWILIO_AUTH_TOKEN));
});

test('Twilio: a BSUID sender is answered at its own address', async () => {
  await h.twilioMessage(twilioInbound({ sid: 'SMbsuid', from: 'KE.3690423947798358' }));
  await h.settle();
  assert.equal(h.http.calls[0].to, 'whatsapp:KE.3690423947798358');
  assert.equal((await WhatsAppMessage.findOne({ providerId: 'SMbsuid' })).phone, 'KE.3690423947798358');
});

test('Twilio: status callbacks only move forward and failed is final', async () => {
  await h.twilioMessage(twilioInbound({ sid: 'SMstatus' }));
  await h.settle();
  const reply = await WhatsAppMessage.findOne({ replyToProviderId: 'SMstatus' });
  const status = async (s) => {
    await h.twilioStatus({ MessageSid: reply.providerId, MessageStatus: s, AccountSid: 'ACtest' });
    return (await WhatsAppMessage.findById(reply._id)).status;
  };
  assert.equal(await status('delivered'), 'delivered');
  assert.equal(await status('sent'), 'delivered');
  assert.equal(await status('read'), 'read');
  assert.equal(await status('delivered'), 'read');
  assert.equal(await status('undelivered'), 'failed');
  assert.equal(await status('read'), 'failed');
});

test('Meta: webhook is closed while Twilio is the provider, and works when selected', async () => {
  const payload = {
    object: 'whatsapp_business_account',
    entry: [{ changes: [{ value: { messages: [{ from: '254711111111', id: 'wamid.meta1', timestamp: '1760000000', type: 'text', text: { body: 'hi' } }] } }] }],
  };
  assert.equal((await h.metaWebhook(payload)).status, 404);
  process.env.WHATSAPP_PROVIDER = 'meta';
  try {
    assert.equal((await h.metaWebhook(payload, { sign: false })).status, 403);
    assert.equal((await h.metaWebhook(payload)).status, 200);
    await h.settle();
    assert.equal((await rowsFor('wamid.meta1')).length, 2);
    assert.equal(h.http.calls[0].provider, 'meta');
  } finally {
    process.env.WHATSAPP_PROVIDER = 'twilio';
  }
});
