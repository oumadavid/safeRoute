// Shared test setup: throwaway MongoDB, test-only env, and every outbound HTTP call intercepted.
// Nothing here reads backend/.env, and no request leaves the machine.
const crypto = require('crypto');
const axios = require('axios');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const request = require('supertest');
const webPush = require('web-push');
const { MongoMemoryServer } = require('mongodb-memory-server');

const TWILIO_PUBLIC = 'https://saferoute.test';
const TWILIO_TOKEN = 'test-twilio-auth-token';
const META_SECRET = 'test-meta-app-secret';
const JWT_SECRET = 'test-jwt-secret';
const BOT_NUMBER = '+14155238886';

function setTestEnv(overrides = {}) {
  const vapid = webPush.generateVAPIDKeys();
  Object.assign(process.env, {
    NODE_ENV: 'test',
    JWT_SECRET,
    JWT_EXPIRES_IN: '1h',
    VAPID_PUBLIC_KEY: vapid.publicKey,
    VAPID_PRIVATE_KEY: vapid.privateKey,
    WHATSAPP_PROVIDER: 'twilio',
    TWILIO_ACCOUNT_SID: 'ACtest',
    TWILIO_AUTH_TOKEN: TWILIO_TOKEN,
    TWILIO_WHATSAPP_FROM: `whatsapp:${BOT_NUMBER}`,
    TWILIO_WEBHOOK_URL: TWILIO_PUBLIC,
    WHATSAPP_TOKEN: 'test-meta-token',
    WHATSAPP_PHONE_NUMBER_ID: '111',
    WHATSAPP_APP_SECRET: META_SECRET,
    WHATSAPP_VERIFY_TOKEN: 'test-verify',
    WHATSAPP_SANDBOX_NUMBER: BOT_NUMBER,
    AT_USERNAME: 'test-at',
    AT_API_KEY: 'test-at-key',
    BREVO_API_KEY: '',
    ...overrides,
  });
}

/** Records every axios.post and answers it locally. Unknown hosts throw so a test cannot reach the network. */
function interceptHttp() {
  const calls = [];
  // media: url or Meta media id → { bytes, contentType }. transcribe: { text } | { error } | { delayMs, text }.
  const control = { failTo: new Set(), delayMs: new Map(), media: new Map(), transcribe: { text: 'Test transcript' } };
  let n = 0;
  axios.post = async (url, body, cfg = {}) => {
    const target = String(url);
    if (target.includes('api.twilio.com')) {
      const form = new URLSearchParams(body.toString());
      const call = { provider: 'twilio', to: form.get('To'), from: form.get('From'), body: form.get('Body'), contentSid: form.get('ContentSid'), contentVariables: form.get('ContentVariables'), callback: form.get('StatusCallback') };
      calls.push(call);
      if (control.delayMs.has(call.to)) await new Promise((r) => setTimeout(r, control.delayMs.get(call.to)));
      if (control.failTo.has(call.to)) {
        const err = new Error('Request failed with status code 400');
        err.response = { status: 400, data: { code: 63015, message: 'Test: not joined', more_info: 'https://www.twilio.com/docs/errors/63015', status: 400 } };
        throw err;
      }
      n += 1;
      return { data: { sid: `SMtest${String(n).padStart(6, '0')}`, status: 'queued' } };
    }
    if (target.includes('graph.facebook.com')) {
      calls.push({ provider: 'meta', to: body.to, body: body.text && body.text.body, template: body.template && body.template.name });
      n += 1;
      return { data: { messages: [{ id: `wamid.test${n}` }] } };
    }
    if (target.includes('api.openai.com')) {
      calls.push({ provider: 'openai', url: target, model: body && body.get ? body.get('model') : undefined });
      const plan = control.transcribe || {};
      if (plan.delayMs) await new Promise((r) => setTimeout(r, plan.delayMs));
      if (plan.error) throw Object.assign(new Error(plan.error), { response: { status: 500, data: { error: { message: plan.error } } } });
      return { data: { text: plan.text } };
    }
    if (target.includes('africastalking.com')) {
      calls.push({ provider: 'sms', to: body.get ? body.get('to') : undefined, body: body.get ? body.get('message') : undefined });
      return { data: { SMSMessageData: { Recipients: [{ statusCode: 101, status: 'Success' }] } } };
    }
    throw new Error(`Test tried to reach the network: ${target}`);
  };
  const serveBytes = (key, cfg = {}) => {
    const item = control.media.get(key);
    if (!item) throw Object.assign(new Error('Request failed with status code 404'), { response: { status: 404 } });
    if (cfg.maxContentLength && cfg.maxContentLength > 0 && item.bytes.length > cfg.maxContentLength) {
      throw Object.assign(new Error(`maxContentLength size of ${cfg.maxContentLength} exceeded`), { code: 'ERR_BAD_RESPONSE' });
    }
    return { data: Buffer.from(item.bytes), headers: { 'content-type': item.contentType || 'application/octet-stream' } };
  };
  axios.get = async (url, cfg = {}) => {
    const target = String(url);
    if (target.includes('api.twilio.com') && target.includes('/Media/')) {
      calls.push({ provider: 'twilio-media', url: target, auth: cfg.auth });
      return serveBytes(target, cfg);
    }
    const graph = target.match(/graph\.facebook\.com\/[^/]+\/(\w+)$/);
    if (graph) {
      calls.push({ provider: 'meta-media-url', id: graph[1] });
      return { data: { url: `https://lookaside.fbsbx.com/media/${graph[1]}` } };
    }
    const lookaside = target.match(/lookaside\.fbsbx\.com\/media\/(\w+)$/);
    if (lookaside) {
      calls.push({ provider: 'meta-media', id: lookaside[1] });
      return serveBytes(lookaside[1], cfg);
    }
    throw new Error(`Test tried to reach the network: ${target}`);
  };
  return { calls, control };
}

async function startHarness(envOverrides = {}) {
  setTestEnv(envOverrides);
  const http = interceptHttp();
  const mongod = await MongoMemoryServer.create({ instance: { launchTimeout: 120000 } });
  await mongoose.connect(mongod.getUri('saferoute_test'));
  const { app } = require('../../app');
  // Build unique indexes before tests rely on them.
  await Promise.all(Object.values(mongoose.models).map((model) => model.init()));

  const harness = {
    app,
    api: () => request(app),
    http,
    mongoose,
    async stop() {
      await mongoose.disconnect();
      await mongod.stop();
    },
    async reset() {
      const collections = await mongoose.connection.db.collections();
      await Promise.all(collections.map((c) => c.deleteMany({})));
      http.calls.length = 0;
      http.control.failTo.clear();
      http.control.delayMs.clear();
      http.control.media.clear();
      http.control.transcribe = { text: 'Test transcript' };
    },
    /** Wait until no outbound row is still pending (replies are sent after the webhook answers). */
    async settle(ms = 10000) {
      const WhatsAppMessage = mongoose.model('WhatsAppMessage');
      const end = Date.now() + ms;
      while (Date.now() < end) {
        if ((await WhatsAppMessage.countDocuments({ direction: 'outbound', status: 'pending' })) === 0) return;
        await new Promise((r) => setTimeout(r, 25));
      }
      throw new Error('outbound rows still pending');
    },
    async createUser(overrides = {}) {
      const User = mongoose.model('User');
      const tag = crypto.randomBytes(4).toString('hex');
      const user = await User.create({
        username: `user_${tag}`,
        email: `user_${tag}@example.test`,
        password: 'Password123!',
        firstName: 'Amina',
        lastName: 'Test',
        emailVerified: true,
        ...overrides,
      });
      const token = jwt.sign({ id: user._id }, JWT_SECRET, { expiresIn: '1h' });
      return { user, token, auth: { Authorization: `Bearer ${token}` } };
    },
    /** POST a Twilio inbound message, signed the way Twilio signs it. */
    twilioMessage(fields, { path = '/api/whatsapp/twilio/webhook', sign = true } = {}) {
      return twilioPost(app, path, fields, sign);
    },
    twilioStatus(fields, { sign = true } = {}) {
      return twilioPost(app, '/api/whatsapp/twilio/status', fields, sign);
    },
    /** POST a Meta webhook body, signed with the app secret. */
    metaWebhook(payload, { sign = true } = {}) {
      const raw = Buffer.from(JSON.stringify(payload));
      const req = request(app).post('/api/whatsapp/webhook').set('Content-Type', 'application/json');
      if (sign) req.set('X-Hub-Signature-256', `sha256=${crypto.createHmac('sha256', META_SECRET).update(raw).digest('hex')}`);
      return req.send(raw.toString());
    },
  };
  return harness;
}

function twilioPost(app, path, fields, sign) {
  const { expectedTwilioSignature, formParams } = require('../../services/twilioSignature');
  const form = new URLSearchParams();
  for (const [k, v] of Object.entries(fields)) if (v !== undefined) form.append(k, v);
  const body = form.toString();
  const req = request(app).post(path).set('Content-Type', 'application/x-www-form-urlencoded');
  if (sign) req.set('X-Twilio-Signature', expectedTwilioSignature(TWILIO_TOKEN, `${TWILIO_PUBLIC}${path}`, formParams(Buffer.from(body))));
  return req.send(body);
}

let sidCounter = 0;
/** A Twilio inbound WhatsApp message. `from` is a phone (+254...) or a BSUID (KE.123...). */
function twilioInbound({ sid, from = '+254712345678', bsuid, body = 'hello', profileName = 'Test Person', ...extra } = {}) {
  sidCounter += 1;
  return {
    MessageSid: sid || `SMin${Date.now()}${sidCounter}`,
    AccountSid: 'ACtest',
    From: `whatsapp:${from}`,
    To: `whatsapp:${BOT_NUMBER}`,
    Body: body,
    NumMedia: '0',
    ProfileName: profileName,
    ExternalUserId: bsuid ? `whatsapp:${bsuid}` : undefined,
    ...extra,
  };
}

module.exports = {
  BOT_NUMBER,
  startHarness,
  twilioInbound,
};
