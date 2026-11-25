// The outbound rules live in the outbound service: opt-in gates every non-command send, the
// 24-hour window gates every free-form send, and an opted-out person gets only the STOP confirmation.
const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { startHarness, twilioInbound } = require('./helpers/harness');

let h;
let Identity;
let WhatsAppMessage;
let outbound;
before(async () => {
  h = await startHarness();
  Identity = h.mongoose.model('WhatsAppIdentity');
  WhatsAppMessage = h.mongoose.model('WhatsAppMessage');
  outbound = require('../services/whatsappOutbound');
});
after(async () => { await h.stop(); });
beforeEach(async () => {
  await h.reset();
  delete process.env.TWILIO_CONTENT_SID_MISSED_CHECKIN;
});

const HOUR = 60 * 60 * 1000;
const person = (status, lastInboundAgoMs) => ({
  _id: 'x',
  bsuid: 'KE.1',
  optIn: { status },
  lastInboundAt: lastInboundAgoMs === null ? undefined : new Date(Date.now() - lastInboundAgoMs),
});

test('decideSend: the full rule table', () => {
  process.env.TWILIO_CONTENT_SID_MISSED_CHECKIN = 'HXtest';
  const d = (identity, kind, templateKey) => {
    const r = outbound.decideSend(identity, { kind, templateKey });
    return r.ok ? 'ok' : r.reason;
  };
  // command replies: window only
  assert.equal(d(person('none', HOUR), 'command_reply'), 'ok');
  assert.equal(d(person('opted_in', HOUR), 'command_reply'), 'ok');
  assert.equal(d(person('none', 25 * HOUR), 'command_reply'), 'outside_window');
  assert.equal(d(person('opted_out', HOUR), 'command_reply'), 'opted_out');
  // STOP confirmation: the one thing an opted-out person gets, still inside the window
  assert.equal(d(person('opted_out', HOUR), 'stop_confirmation'), 'ok');
  assert.equal(d(person('opted_out', 25 * HOUR), 'stop_confirmation'), 'outside_window');
  // free-form messages: opt-in and window
  assert.equal(d(person('none', HOUR), 'message'), 'not_opted_in');
  assert.equal(d(person('opted_in', HOUR), 'message'), 'ok');
  assert.equal(d(person('opted_in', 25 * HOUR), 'message'), 'outside_window');
  assert.equal(d(person('opted_in', null), 'message'), 'outside_window');
  assert.equal(d(person('opted_out', HOUR), 'message'), 'opted_out');
  // templates: opt-in and configuration, no window
  assert.equal(d(person('none', HOUR), 'template', 'missed_checkin'), 'not_opted_in');
  assert.equal(d(person('opted_out', HOUR), 'template', 'missed_checkin'), 'opted_out');
  assert.equal(d(person('opted_in', 72 * HOUR), 'template', 'missed_checkin'), 'ok');
  assert.equal(d(person('opted_in', HOUR), 'template', 'sos'), 'template_not_configured');
  assert.equal(d(person('opted_in', HOUR), 'template', 'not_a_template'), 'template_not_configured');
  // nobody to send to
  assert.equal(d(null, 'message'), 'unknown_recipient');
  assert.equal(d(person('opted_in', HOUR), 'shout'), 'unknown_kind');
});

async function savedIdentity(status, lastInboundAgoMs = HOUR) {
  return (await Identity.create({
    provider: 'twilio',
    bsuid: `KE.${Math.floor(Math.random() * 1e9)}`,
    optIn: { status },
    lastInboundAt: new Date(Date.now() - lastInboundAgoMs),
  })).toObject();
}

test('a safety template is refused in code when the person has not opted in', async () => {
  process.env.TWILIO_CONTENT_SID_MISSED_CHECKIN = 'HXtest';
  const identity = await savedIdentity('none');
  const result = await outbound.sendWhatsApp({ identity, kind: 'template', templateKey: 'missed_checkin', variables: { studentName: 'Amina', place: 'Gate B' } });
  assert.equal(result.status, 'refused');
  assert.equal(result.reason, 'not_opted_in');
  assert.equal(h.http.calls.length, 0, 'nothing reached the provider');
  const row = await WhatsAppMessage.findById(result.rowId).lean();
  assert.equal(row.status, 'refused');
  assert.equal(row.error, 'not_opted_in');
  assert.equal(row.kind, 'template');
});

test('a template is refused until its approved id is configured', async () => {
  const identity = await savedIdentity('opted_in');
  const result = await outbound.sendWhatsApp({ identity, kind: 'template', templateKey: 'missed_checkin', variables: {} });
  assert.equal(result.reason, 'template_not_configured');
  assert.equal(h.http.calls.length, 0);
});

test('an opted-in person gets a configured template, outside the window too', async () => {
  process.env.TWILIO_CONTENT_SID_MISSED_CHECKIN = 'HXtest';
  const identity = await savedIdentity('opted_in', 72 * HOUR);
  const result = await outbound.sendWhatsApp({ identity, kind: 'template', templateKey: 'missed_checkin', variables: { studentName: 'Amina', place: 'Gate B' } });
  assert.equal(result.status, 'sent');
  assert.equal(h.http.calls.length, 1);
  assert.equal(h.http.calls[0].contentSid, 'HXtest');
  assert.deepEqual(JSON.parse(h.http.calls[0].contentVariables), { 1: 'Amina', 2: 'Gate B' });
  assert.equal(h.http.calls[0].to, `whatsapp:${identity.bsuid}`);
  const row = await WhatsAppMessage.findById(result.rowId).lean();
  assert.equal(row.status, 'sent');
  assert.match(row.bodySummary, /PLACEHOLDER template missed_checkin: Amina/);
});

test('Meta templates go out by name with ordered body parameters', async () => {
  process.env.WHATSAPP_PROVIDER = 'meta';
  process.env.META_TEMPLATE_SOS = 'saferoute_sos';
  try {
    const identity = (await Identity.create({ provider: 'meta', phone: '254700000001', optIn: { status: 'opted_in' } })).toObject();
    const result = await outbound.sendWhatsApp({ identity, kind: 'template', templateKey: 'sos', variables: { studentName: 'Amina', mapLink: 'https://x.test/m' } });
    assert.equal(result.status, 'sent');
    assert.equal(h.http.calls[0].provider, 'meta');
    assert.equal(h.http.calls[0].template, 'saferoute_sos');
    assert.equal(h.http.calls[0].to, '254700000001');
  } finally {
    process.env.WHATSAPP_PROVIDER = 'twilio';
    delete process.env.META_TEMPLATE_SOS;
  }
});

test('free-form messages need opt-in and the window', async () => {
  const notIn = await savedIdentity('none');
  assert.equal((await outbound.sendWhatsApp({ identity: notIn, kind: 'message', body: 'hi' })).reason, 'not_opted_in');
  const stale = await savedIdentity('opted_in', 30 * HOUR);
  assert.equal((await outbound.sendWhatsApp({ identity: stale, kind: 'message', body: 'hi' })).reason, 'outside_window');
  const fresh = await savedIdentity('opted_in');
  assert.equal((await outbound.sendWhatsApp({ identity: fresh, kind: 'message', body: 'hi' })).status, 'sent');
  assert.equal(h.http.calls.length, 1);
});

test('an opted-out person gets nothing, except the STOP confirmation', async () => {
  process.env.TWILIO_CONTENT_SID_MISSED_CHECKIN = 'HXtest';
  const identity = await savedIdentity('opted_out');
  for (const kind of ['message', 'command_reply']) {
    assert.equal((await outbound.sendWhatsApp({ identity, kind, body: 'x' })).reason, 'opted_out');
  }
  assert.equal((await outbound.sendWhatsApp({ identity, kind: 'template', templateKey: 'missed_checkin' })).reason, 'opted_out');
  assert.equal(h.http.calls.length, 0);
  assert.equal((await outbound.sendWhatsApp({ identity, kind: 'stop_confirmation', body: 'stopped' })).status, 'sent');
  assert.equal(h.http.calls.length, 1);
});

test('a provider failure is recorded, not thrown', async () => {
  const identity = await savedIdentity('opted_in');
  h.http.control.failTo.add(`whatsapp:${identity.bsuid}`);
  const result = await outbound.sendWhatsApp({ identity, kind: 'message', body: 'hi' });
  assert.equal(result.status, 'failed');
  assert.match(result.error, /Twilio 400/);
  assert.equal((await WhatsAppMessage.findById(result.rowId)).status, 'failed');
});

test('an opted-out sender writing in gets no reply, and the refusal is logged', async () => {
  await Identity.create({ provider: 'twilio', bsuid: 'KE.777', optIn: { status: 'opted_out' } });
  const res = await h.twilioMessage(twilioInbound({ sid: 'SMoptedout', from: 'KE.777', bsuid: 'KE.777', body: 'hey' }));
  assert.equal(res.status, 200);
  await h.settle();
  assert.equal(h.http.calls.length, 0);
  const reply = await WhatsAppMessage.findOne({ replyToProviderId: 'SMoptedout' }).lean();
  assert.equal(reply.status, 'refused');
  assert.equal(reply.error, 'opted_out');
});
