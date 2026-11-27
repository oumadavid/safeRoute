const crypto = require('crypto');
const assert = require('assert');

// The inbound path reaches check-ins and web push, which needs VAPID keys to load; use throwaway ones.
if (!process.env.VAPID_PUBLIC_KEY || !process.env.VAPID_PRIVATE_KEY) {
  const keys = require('web-push').generateVAPIDKeys();
  process.env.VAPID_PUBLIC_KEY = keys.publicKey;
  process.env.VAPID_PRIVATE_KEY = keys.privateKey;
}
const { verifyMetaSignature, safeEqual } = require('../services/whatsappSignature');
const { readWebhook } = require('../services/whatsappPayload');
const { describeGraphError } = require('../services/whatsappService');

const secret = 'test-secret';
const payload = {
  object: 'whatsapp_business_account',
  entry: [{
    changes: [{
      value: {
        messages: [{
          from: '254712345678',
          id: 'wamid.IN.1',
          timestamp: '1710000000',
          type: 'text',
          text: { body: 'hello from Juja' },
        }],
        statuses: [{
          id: 'wamid.OUT.1',
          status: 'delivered',
          timestamp: '1710000005',
        }],
      },
    }],
  }],
};
const raw = Buffer.from(JSON.stringify(payload));
const signature = `sha256=${crypto.createHmac('sha256', secret).update(raw).digest('hex')}`;

assert.strictEqual(verifyMetaSignature(raw, signature, secret), true);
assert.strictEqual(verifyMetaSignature(raw, 'sha256=deadbeef', secret), false);
assert.strictEqual(verifyMetaSignature(raw, '', secret), false);
assert.strictEqual(verifyMetaSignature(Buffer.from('{}'), signature, ''), false);
assert.strictEqual(safeEqual('abc', 'abc'), true);
assert.strictEqual(safeEqual('abc', 'abd'), false);

const parsed = readWebhook(JSON.parse(raw.toString('utf8')));
assert.strictEqual(parsed.messages.length, 1);
assert.strictEqual(parsed.messages[0].id, 'wamid.IN.1');
assert.strictEqual(parsed.messages[0].from, '254712345678');
assert.strictEqual(parsed.messages[0].summary, 'hello from Juja');
assert.strictEqual(parsed.statuses.length, 1);
assert.strictEqual(parsed.statuses[0].status, 'delivered');

const again = readWebhook(JSON.parse(raw.toString('utf8')));
assert.strictEqual(again.messages[0].id, parsed.messages[0].id);

const metaFailure = {
  message: 'Request failed with status code 400',
  config: { headers: { Authorization: 'Bearer secret-token' } },
  response: {
    status: 400,
    data: { error: { message: 'Invalid parameter', code: 100, error_subcode: 33, error_data: { details: 'bad to' }, fbtrace_id: 'TRACE1' } },
  },
};
const described = describeGraphError(metaFailure);
assert.strictEqual(described, 'Meta 400: Invalid parameter [code 100, subcode 33] - bad to (fbtrace TRACE1)');
assert.ok(!described.includes('secret-token'));
assert.strictEqual(describeGraphError(new Error('timeout of 15000ms exceeded')), 'WhatsApp send failed: timeout of 15000ms exceeded');

// ── Twilio ───────────────────────────────────────────────────────────────────
// No MongoDB and no network. Signature vectors below were produced by the official
// twilio SDK (getExpectedTwilioSignature, twilio@5.3.0) for these exact inputs.
const {
  expectedTwilioSignature, formParams, twilioPublicUrl, verifyTwilioSignature,
} = require('../services/twilioSignature');
const { readTwilioMessage, readTwilioStatus } = require('../services/twilioPayload');
const { normalizePhone, twilioAddress } = require('../services/whatsappPhone');
const { describeTwilioError } = require('../services/whatsappService');

const twilioToken = 'check-twilio-token';
const twilioUrl = 'https://saferoute.example.com/api/whatsapp/twilio/webhook';
const twilioRaw = Buffer.from(new URLSearchParams({
  MessageSid: 'SMcheck0001',
  AccountSid: 'ACcheck',
  From: 'whatsapp:+254712345678',
  To: 'whatsapp:+14155238886',
  Body: 'hello from Juja',
  NumMedia: '0',
}).toString());
const twilioParams = formParams(twilioRaw);
const sdkSignature = 'xzRQAxqrlcz+WLLDg2Roo6gLbBA=';
const sdkSignatureWithPort = 'a/uwnrq6XlEXD8WnLWbZbVtrefY=';

// Valid signatures
assert.strictEqual(expectedTwilioSignature(twilioToken, twilioUrl, twilioParams), sdkSignature);
assert.strictEqual(verifyTwilioSignature(twilioToken, sdkSignature, twilioUrl, twilioParams), true);
assert.strictEqual(verifyTwilioSignature(twilioToken, sdkSignatureWithPort, twilioUrl, twilioParams), true, 'Twilio may sign with :443');
assert.strictEqual(
  verifyTwilioSignature(twilioToken, sdkSignature, twilioPublicUrl('https://saferoute.example.com/', '/api/whatsapp/twilio/webhook'), twilioParams),
  true,
  'TWILIO_WEBHOOK_URL with a trailing slash still builds the signed URL'
);
// Invalid signatures
assert.strictEqual(verifyTwilioSignature('wrong-token', sdkSignature, twilioUrl, twilioParams), false);
assert.strictEqual(verifyTwilioSignature(twilioToken, '', twilioUrl, twilioParams), false);
assert.strictEqual(verifyTwilioSignature(twilioToken, 'AAAAAAAAAAAAAAAAAAAAAAAAAAA=', twilioUrl, twilioParams), false);
assert.strictEqual(verifyTwilioSignature('', sdkSignature, twilioUrl, twilioParams), false);
assert.strictEqual(verifyTwilioSignature(twilioToken, sdkSignature, `${twilioUrl}/`, twilioParams), false, 'trailing slash on the path');
assert.strictEqual(verifyTwilioSignature(twilioToken, sdkSignature, 'http://127.0.0.1:5000/api/whatsapp/twilio/webhook', twilioParams), false, 'internal URL behind the proxy');
assert.strictEqual(verifyTwilioSignature(twilioToken, sdkSignature, twilioUrl, { ...twilioParams, Body: 'tampered' }), false);

// Payload and phone format
const twilioIn = readTwilioMessage(twilioParams);
assert.deepStrictEqual(twilioIn.messages, [{
  id: 'SMcheck0001',
  from: '254712345678',
  summary: 'hello from Juja',
  text: 'hello from Juja',
  media: [],
  location: undefined,
  timestamp: undefined,
  sender: { provider: 'twilio', bsuid: undefined, phone: '254712345678', profileName: undefined },
}]);
const withExternal = readTwilioMessage({ ...twilioParams, ExternalUserId: 'whatsapp:KE.3690423947798358', ProfileName: 'Amina' });
assert.deepStrictEqual(withExternal.messages[0].sender, { provider: 'twilio', bsuid: 'KE.3690423947798358', phone: '254712345678', profileName: 'Amina' });
assert.strictEqual(twilioIn.messages[0].from, parsed.messages[0].from, 'Twilio and Meta rows store the same phone format');
assert.strictEqual(normalizePhone('whatsapp:+254712345678'), '254712345678');
assert.strictEqual(twilioAddress('254712345678'), 'whatsapp:+254712345678');
// BSUID senders (WhatsApp username users): kept as-is, never read as a phone number
const bsuidIn = readTwilioMessage({ ...twilioParams, MessageSid: 'SMcheck0002', From: 'whatsapp:KE.3690423947798358' });
assert.strictEqual(bsuidIn.messages[0].from, 'KE.3690423947798358');
assert.strictEqual(twilioAddress('KE.3690423947798358'), 'whatsapp:KE.3690423947798358');
assert.strictEqual(twilioAddress('whatsapp:US.ABC123xyz'), 'whatsapp:US.ABC123xyz');
assert.strictEqual(readTwilioMessage({ ...twilioParams, From: 'whatsapp:BR.ENT.abc123' }).messages[0].from, 'BR.ENT.abc123');
assert.deepStrictEqual(readTwilioMessage({ ...twilioParams, From: 'whatsapp:<script>' }).messages, [], 'unrecognised From is not stored');
assert.strictEqual(twilioAddress('+1 (415) 523-8886'), 'whatsapp:+14155238886');
assert.strictEqual(readTwilioMessage({ ...twilioParams, Body: '', NumMedia: '1', MediaContentType0: 'image/jpeg' }).messages[0].summary, '[image]');
// Media and location pins (Sprint 6): kept for the report flow, downloaded later with the Auth Token.
const withPhoto = readTwilioMessage({ ...twilioParams, Body: 'REPORT theft', NumMedia: '1', MediaContentType0: 'image/jpeg', MediaUrl0: 'https://api.twilio.com/2010-04-01/Accounts/ACx/Messages/MMx/Media/MEx' });
assert.deepStrictEqual(withPhoto.messages[0].media, [{ provider: 'twilio', url: 'https://api.twilio.com/2010-04-01/Accounts/ACx/Messages/MMx/Media/MEx', contentType: 'image/jpeg' }]);
assert.deepStrictEqual(readTwilioMessage({ ...twilioParams, Body: '', Latitude: '-1.1016', Longitude: '37.0144' }).messages[0].location, { lat: -1.1016, lng: 37.0144 });
assert.strictEqual(readTwilioMessage({ ...twilioParams, Latitude: '200', Longitude: '37' }).messages[0].location, undefined, 'impossible coordinates are dropped');
assert.deepStrictEqual(readTwilioStatus({ MessageSid: 'SMx', MessageStatus: 'queued' }).statuses, []);
assert.strictEqual(readTwilioStatus({ MessageSid: 'SMx', MessageStatus: 'undelivered', ErrorCode: '63016' }).statuses[0].status, 'failed');
assert.strictEqual(readTwilioStatus({ MessageSid: 'SMx', MessageStatus: 'undelivered', ErrorCode: '63016' }).statuses[0].error, 'Twilio undelivered [code 63016]');

// Error format: the response body only, never the Auth Token from the request
const twilioFailure = {
  message: 'Request failed with status code 400',
  config: { auth: { username: 'ACcheck', password: twilioToken } },
  response: { status: 400, data: { code: 63015, message: 'Not joined', more_info: 'https://www.twilio.com/docs/errors/63015', status: 400 } },
};
assert.strictEqual(describeTwilioError(twilioFailure), 'Twilio 400: Not joined [code 63015] - https://www.twilio.com/docs/errors/63015');
assert.ok(!describeTwilioError(twilioFailure).includes(twilioToken));

/**
 * Duplicate MessageSid and status ordering, through the real handleEvents / deliverReplies,
 * against an in-memory stand-in for the WhatsAppMessage model that enforces the same two
 * unique indexes (providerId; outbound replyToProviderId) and the same update filters.
 */
async function checkTwilioFlow() {
  const axios = require('axios');
  const WhatsAppMessage = require('../models/WhatsAppMessage');
  // No database here: every sender resolves to one fixed identity that has just written.
  // Identity, opt-in and linking flows are covered against MongoDB in `npm test`.
  const identityService = require('../services/whatsappIdentity');
  identityService.resolveIdentity = async () => ({ _id: 'identity-1', lastInboundAt: new Date(), optIn: { status: 'none' } });
  require('../services/checkinNotifier').syncStatus = async () => {};
  const inbound = require('../services/whatsappInbound');

  const rows = [];
  let nextId = 1;
  const duplicateKey = () => Object.assign(new Error('E11000 duplicate key'), { code: 11000 });
  const matches = (row, filter) => Object.entries(filter).every(([key, want]) => (
    want && typeof want === 'object' && Array.isArray(want.$in) ? want.$in.includes(row[key]) : row[key] === want
  ));
  WhatsAppMessage.create = async (doc) => {
    if (doc.providerId && rows.some((r) => r.providerId === doc.providerId)) throw duplicateKey();
    if (doc.direction === 'outbound' && typeof doc.replyToProviderId === 'string'
      && rows.some((r) => r.direction === 'outbound' && r.replyToProviderId === doc.replyToProviderId)) throw duplicateKey();
    const row = { _id: nextId++, ...doc };
    rows.push(row);
    return row;
  };
  WhatsAppMessage.findOne = (filter) => ({ select: () => ({ lean: async () => rows.find((r) => matches(r, filter)) || null }) });
  WhatsAppMessage.updateOne = async (filter, update) => {
    const row = rows.find((r) => matches(r, filter));
    if (row) Object.assign(row, update.$set);
    return { matchedCount: row ? 1 : 0 };
  };

  const sent = [];
  const realPost = axios.post;
  axios.post = async (url, form) => {
    sent.push({ url, to: form.get('To'), from: form.get('From'), callback: form.get('StatusCallback') });
    return { data: { sid: `SMreply${sent.length}`, status: 'queued' } };
  };
  const saved = { ...process.env };
  Object.assign(process.env, {
    WHATSAPP_PROVIDER: 'twilio',
    TWILIO_ACCOUNT_SID: 'ACcheck',
    TWILIO_AUTH_TOKEN: twilioToken,
    TWILIO_WHATSAPP_FROM: '+14155238886',
    TWILIO_WEBHOOK_URL: 'https://saferoute.example.com',
  });

  try {
    // First delivery: one inbound row, one outbound claim, one send
    await inbound.deliverReplies(await inbound.handleTwilioMessage(twilioParams));
    assert.strictEqual(rows.length, 2);
    assert.strictEqual(sent.length, 1);
    assert.strictEqual(sent[0].to, 'whatsapp:+254712345678');
    assert.strictEqual(sent[0].from, 'whatsapp:+14155238886');
    assert.strictEqual(sent[0].callback, 'https://saferoute.example.com/api/whatsapp/twilio/status');
    const reply = rows.find((r) => r.direction === 'outbound');
    assert.strictEqual(reply.status, 'sent');
    assert.strictEqual(reply.providerId, 'SMreply1');
    assert.strictEqual(reply.phone, '254712345678');

    // Duplicate MessageSid: 0 rows, 0 sends
    await inbound.deliverReplies(await inbound.handleTwilioMessage(twilioParams));
    assert.strictEqual(rows.length, 2, 'duplicate MessageSid adds no rows');
    assert.strictEqual(sent.length, 1, 'duplicate MessageSid sends nothing');

    // Status ordering: forward only, failed is terminal
    const status = async (s) => { await inbound.handleTwilioStatus({ MessageSid: 'SMreply1', MessageStatus: s }); return reply.status; };
    assert.strictEqual(await status('queued'), 'sent');
    assert.strictEqual(await status('delivered'), 'delivered');
    assert.strictEqual(await status('sent'), 'delivered', 'late sent does not move delivered back');
    assert.strictEqual(await status('read'), 'read');
    assert.strictEqual(await status('delivered'), 'read', 'late delivered does not move read back');
    assert.strictEqual(await status('undelivered'), 'failed', 'failed always applies');
    assert.strictEqual(await status('read'), 'failed', 'failed is terminal');
    assert.strictEqual(rows.find((r) => r.direction === 'inbound').status, 'received', 'status callbacks never touch inbound rows');

    // A BSUID sender is answered at its own address, not at the digits inside it
    await inbound.deliverReplies(await inbound.handleTwilioMessage({
      ...twilioParams, MessageSid: 'SMcheck0003', From: 'whatsapp:KE.3690423947798358',
    }));
    assert.strictEqual(sent.length, 2);
    assert.strictEqual(sent[1].to, 'whatsapp:KE.3690423947798358');
    const bsuidReply = rows.find((r) => r.replyToProviderId === 'SMcheck0003');
    assert.strictEqual(bsuidReply.phone, 'KE.3690423947798358');
    assert.strictEqual(bsuidReply.status, 'sent');

    // Meta refuses a BSUID instead of sending to its digits
    process.env.WHATSAPP_PROVIDER = 'meta';
    process.env.WHATSAPP_TOKEN = 'meta-token';
    process.env.WHATSAPP_PHONE_NUMBER_ID = '111';
    await assert.rejects(require('../services/whatsappService').sendText('KE.3690423947798358', 'x'), /BSUID/);
    assert.strictEqual(sent.length, 2, 'nothing was sent for the refused BSUID');
  } finally {
    axios.post = realPost;
    for (const key of Object.keys(process.env)) if (!(key in saved)) delete process.env[key];
    Object.assign(process.env, saved);
  }
}

checkTwilioFlow()
  .then(() => console.log('whatsapp webhook checks passed'))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
