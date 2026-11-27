// Sprint 6: voice notes on a WhatsApp report: caps, transcription (machine-generated, unverified),
// the one-time provider notice, and audio retention.
const { test, before, after, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const { startHarness, twilioInbound } = require('./helpers/harness');
const fixtures = require('./helpers/media');
const config = require('../config/incidentIntake');

let h;
let Identity;
let Incident;
let WhatsAppMessage;
let incidentMedia;
let voiceNotes;
let wording;
before(async () => {
  h = await startHarness();
  Identity = h.mongoose.model('WhatsAppIdentity');
  Incident = h.mongoose.model('Incident');
  WhatsAppMessage = h.mongoose.model('WhatsAppMessage');
  incidentMedia = require('../services/incidentMedia');
  voiceNotes = require('../services/incidentVoiceNotes');
  wording = require('../services/whatsappWording');
});
after(async () => { await h.stop(); });
beforeEach(async () => {
  await h.reset();
  process.env.TRANSCRIPTION_PROVIDER = 'openai';
  process.env.OPENAI_API_KEY = 'test-openai-key';
});
afterEach(() => {
  delete process.env.TRANSCRIPTION_PROVIDER;
  delete process.env.OPENAI_API_KEY;
  delete process.env.AUDIO_RETENTION_DAYS;
});

const waitFor = async (fn, ms = 5000) => {
  const end = Date.now() + ms;
  while (Date.now() < end) { if (await fn()) return; await new Promise((r) => setTimeout(r, 20)); }
  throw new Error('timed out waiting');
};
let n = 0;
async function say(bsuid, body, extra = {}) {
  n += 1;
  const sid = `SMvo${n}`;
  await h.twilioMessage(twilioInbound({ sid, from: bsuid, bsuid, body, ...extra }));
  await h.settle();
  return WhatsAppMessage.findOne({ replyToProviderId: sid }).lean();
}
function voice(bytes, contentType = 'audio/ogg') {
  const url = `https://api.twilio.com/2010-04-01/Accounts/ACtest/Messages/MM${++n}/Media/ME${n}`;
  h.http.control.media.set(url, { bytes, contentType });
  return { NumMedia: '1', MediaUrl0: url, MediaContentType0: contentType };
}
const toStudent = (s) => h.http.calls.filter((c) => c.to === `whatsapp:${s.wa.bsuid}`).map((c) => c.body);
const seen = (s, pattern) => waitFor(() => toStudent(s).some((b) => pattern.test(b)));
const report = () => Incident.findOne({}).select('+media +transcript').lean();
const settled = () => waitFor(async () => {
  const r = await report();
  return r && r.transcriptStatus && r.transcriptStatus !== 'pending';
});

async function student() {
  const s = await h.createUser({ firstName: 'Amina', lastName: 'Test' });
  const wa = await Identity.create({ provider: 'twilio', bsuid: `KE.amina${++n}`, userId: s.user._id, optIn: { status: 'opted_in' }, lastInboundAt: new Date() });
  return { ...s, wa };
}

test('a voice-only report: the transcript becomes the labelled description; the audio is kept', async () => {
  const s = await student();
  await say(s.wa.bsuid, 'REPORT');
  h.http.control.transcribe = { text: 'Someone broke the window at hostel B' };
  await say(s.wa.bsuid, '', voice(fixtures.oggOpus(12)));
  await seen(s, /Voice note added to your report/);
  await settled();
  const r = await report();
  assert.equal(r.transcriptStatus, 'done');
  assert.equal(r.transcript, 'Someone broke the window at hostel B');
  assert.equal(r.description, 'Voice note (machine-generated, unverified): Someone broke the window at hostel B');
  assert.equal(r.descriptionSource, 'voice');
  assert.equal(r.media[0].kind, 'audio');
  assert.equal(r.media[0].status, 'stored');
  assert.equal(Math.round(r.media[0].durationSec), 12);
  const call = h.http.calls.find((c) => c.provider === 'openai');
  assert.equal(call.model, 'gpt-4o-mini-transcribe');
});

test('the first voice note gets a one-time notice about the transcription provider; the second does not', async () => {
  const s = await student();
  await say(s.wa.bsuid, 'REPORT theft');
  await say(s.wa.bsuid, '', voice(fixtures.oggOpus(5)));
  await seen(s, /Voice notes are sent to OpenAI to make a written transcript, which is machine-generated and unverified\. The audio is deleted after 30 days/);
  await settled();
  const before = toStudent(s).filter((b) => /Voice notes are sent to/.test(b)).length;
  await say(s.wa.bsuid, '', voice(fixtures.oggOpus(6)));
  await waitFor(() => toStudent(s).filter((b) => /Voice note added/.test(b)).length === 2);
  assert.equal(toStudent(s).filter((b) => /Voice notes are sent to/.test(b)).length, before, 'only once');
  assert.ok((await Identity.findById(s.wa._id).lean()).transcriptionNoticeAt instanceof Date);
});

test('with no provider configured nothing is sent out: no notice, and "transcript unavailable"', async () => {
  delete process.env.TRANSCRIPTION_PROVIDER;
  const s = await student();
  await say(s.wa.bsuid, 'REPORT');
  await say(s.wa.bsuid, '', voice(fixtures.oggOpus(5)));
  await seen(s, /Voice note added/);
  await settled();
  const r = await report();
  assert.equal(r.transcriptStatus, 'unavailable');
  assert.equal(r.description, 'Voice note: transcript unavailable.');
  assert.equal(r.media[0].status, 'stored', 'the audio is still saved');
  assert.equal(h.http.calls.filter((c) => c.provider === 'openai').length, 0);
  assert.equal(toStudent(s).some((b) => /Voice notes are sent to/.test(b)), false);
});

test('a failed transcription keeps the audio and says "transcript unavailable"', async () => {
  const s = await student();
  await say(s.wa.bsuid, 'REPORT');
  h.http.control.transcribe = { error: 'provider down' };
  await say(s.wa.bsuid, '', voice(fixtures.oggOpus(5)));
  await settled();
  const r = await report();
  assert.equal(r.transcriptStatus, 'unavailable');
  assert.equal(r.description, 'Voice note: transcript unavailable.');
  assert.equal(r.media[0].status, 'stored');
  assert.ok(await incidentMedia.totalBytes() > 0);
});

test('a report with text keeps its text as the description; the transcript is stored beside it', async () => {
  const s = await student();
  await say(s.wa.bsuid, 'REPORT theft phone taken at the library');
  await say(s.wa.bsuid, '', voice(fixtures.oggOpus(5)));
  await settled();
  const r = await report();
  assert.equal(r.description, 'theft phone taken at the library');
  assert.equal(r.transcript, 'Test transcript');
});

test('voice notes over 5 minutes, over the size cap, or not Ogg are refused', async () => {
  const s = await student();
  await say(s.wa.bsuid, 'REPORT');
  await say(s.wa.bsuid, '', voice(fixtures.oggOpus(config.AUDIO.maxSeconds + 5)));
  await seen(s, /longer than 5 minutes/);
  await say(s.wa.bsuid, '', voice(fixtures.oggOpus(10, config.AUDIO.maxBytes + 100)));
  await seen(s, /voice note was too big/);
  await say(s.wa.bsuid, '', voice(Buffer.concat([Buffer.from('ID3'), Buffer.alloc(200)]), 'audio/mpeg'));
  await seen(s, /not a JPEG, PNG or GIF photo or a WhatsApp voice note/);
  assert.deepEqual((await report()).media, []);
  assert.equal(await incidentMedia.totalBytes(), 0);
});

test('audio retention: after AUDIO_RETENTION_DAYS the audio is deleted and the transcript kept', async () => {
  const s = await student();
  await say(s.wa.bsuid, 'REPORT');
  await say(s.wa.bsuid, '', voice(fixtures.oggOpus(5)));
  await settled();
  const r = await report();
  const { publicId } = r.media[0];
  const admin = await h.createUser({ role: 'admin' });
  assert.equal((await h.api().get(`/api/media/${publicId}`).set(admin.auth)).status, 200);

  assert.equal(await voiceNotes.deleteExpiredAudio(new Date()), 0, 'not yet');
  process.env.AUDIO_RETENTION_DAYS = '7';
  const later = new Date(Date.now() + 8 * 24 * 60 * 60 * 1000);
  assert.equal(await voiceNotes.deleteExpiredAudio(later), 1);

  const after = await report();
  assert.equal(after.media[0].status, 'deleted');
  assert.equal(after.media[0].deletedReason, 'retention');
  assert.equal(after.media[0].fileId, undefined);
  assert.equal(after.transcript, 'Test transcript', 'the transcript stays');
  assert.equal(await incidentMedia.totalBytes(), 0);
  assert.equal((await h.api().get(`/api/media/${publicId}`).set(admin.auth)).status, 404);
});

test('the opt-in terms mention transcription, and the wording version was bumped', () => {
  assert.match(wording.OPT_IN_TERMS, /speech-to-text provider/);
  assert.equal(wording.WORDING_VERSION, 'placeholder-v2');
});
