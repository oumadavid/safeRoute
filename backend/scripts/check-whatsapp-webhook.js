const crypto = require('crypto');
const assert = require('assert');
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

console.log('whatsapp webhook checks passed');
