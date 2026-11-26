// Sprint 6 foundation: real file types (magic bytes), GridFS storage, who may see report media, and
// verification being the admin's call.
const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { startHarness } = require('./helpers/harness');
const fixtures = require('./helpers/media');
const { sniff, oggDurationSeconds } = require('../services/mediaSniff');

let h;
let Incident;
let incidentMedia;
before(async () => {
  h = await startHarness();
  Incident = h.mongoose.model('Incident');
  incidentMedia = require('../services/incidentMedia');
});
after(async () => { await h.stop(); });
beforeEach(async () => { await h.reset(); });

test('file types are read from the content, never the name: a renamed non-image is refused', () => {
  assert.equal(sniff(fixtures.jpeg()).format, 'jpeg');
  assert.equal(sniff(fixtures.png()).format, 'png');
  assert.equal(sniff(Buffer.concat([Buffer.from('GIF89a'), Buffer.alloc(20)])).format, 'gif');
  assert.equal(sniff(fixtures.oggOpus(3)).kind, 'audio');
  assert.equal(sniff(fixtures.notAnImage()), null, 'HTML renamed to .jpg is not an image');
  assert.equal(sniff(Buffer.from('RIFF....WEBPVP8 ')), null, 'WebP is not one of the app formats');
  assert.equal(sniff(Buffer.alloc(4)), null);
});

test('a voice note duration is read from the Ogg file', () => {
  assert.equal(Math.round(oggDurationSeconds(fixtures.oggOpus(42))), 42);
  assert.equal(Math.round(oggDurationSeconds(fixtures.oggOpus(301))), 301);
  assert.equal(oggDurationSeconds(fixtures.jpeg()), null);
});

async function chatReport({ verified = false } = {}) {
  const s = await h.createUser({ firstName: 'Amina' });
  const incident = await Incident.create({
    userId: s.user._id, type: 'theft', description: 'Bag taken', source: 'whatsapp', locationSource: 'none', isVerified: verified,
  });
  const photo = await incidentMedia.store(fixtures.jpeg(), { contentType: 'image/jpeg', incidentId: incident._id, kind: 'image' });
  const audio = await incidentMedia.store(fixtures.oggOpus(5), { contentType: 'audio/ogg', incidentId: incident._id, kind: 'audio' });
  await Incident.updateOne({ _id: incident._id }, { $set: { media: [
    { kind: 'image', sourceKey: 'SM1:0', status: 'stored', publicId: photo.publicId, fileId: photo.fileId, contentType: 'image/jpeg', size: 2048 },
    { kind: 'audio', sourceKey: 'SM2:0', status: 'stored', publicId: audio.publicId, fileId: audio.fileId, contentType: 'audio/ogg', size: 4096, durationSec: 5 },
  ] } });
  return { ...s, incident, photo, audio };
}

test('a WhatsApp report can have no location; an app report still needs one', async () => {
  const s = await h.createUser();
  await Incident.create({ userId: s.user._id, type: 'other', description: 'x', source: 'whatsapp', locationSource: 'none' });
  await assert.rejects(Incident.create({ userId: s.user._id, type: 'other', description: 'x' }), /location/);
});

test('private fields are not returned by the normal incident list', async () => {
  const f = await chatReport();
  await Incident.updateOne({ _id: f.incident._id }, { $set: { transcript: 'secret words' } });
  const res = await h.api().get('/api/incidents').set(f.auth);
  const row = res.body.incidents.find((i) => String(i._id) === String(f.incident._id));
  assert.ok(row);
  assert.equal(row.transcript, undefined);
  assert.equal(row.media, undefined);
  assert.equal(row.reporterIdentityId, undefined);
  assert.deepEqual(row.images, []);
});

test('photos of an unverified report are admins only; voice notes are always admins only', async () => {
  const f = await chatReport();
  const other = await h.createUser({ firstName: 'Eve' });
  const admin = await h.createUser({ role: 'admin' });
  assert.equal((await h.api().get(`/api/media/${f.photo.publicId}`)).status, 401);
  assert.equal((await h.api().get(`/api/media/${f.photo.publicId}`).set(other.auth)).status, 403);
  assert.equal((await h.api().get(`/api/media/${f.photo.publicId}`).set(f.auth)).status, 403, 'not even the reporter');
  const ok = await h.api().get(`/api/media/${f.photo.publicId}`).set(admin.auth).buffer(true);
  assert.equal(ok.status, 200);
  assert.equal(ok.headers['content-type'], 'image/jpeg');
  assert.equal(ok.headers['cache-control'], 'private, no-store');
  assert.equal((await h.api().get(`/api/media/${f.audio.publicId}`).set(other.auth)).status, 403);
  assert.equal((await h.api().get(`/api/media/${f.audio.publicId}`).set(admin.auth)).status, 200);
  assert.equal((await h.api().get('/api/media/0123456789abcdef0123456789abcdef').set(admin.auth)).status, 404);
});

test('the reporter cannot verify their own report; an admin can, and only then the photos are public', async () => {
  const f = await chatReport();
  await h.api().put(`/api/incidents/${f.incident._id}`).set(f.auth).send({ isVerified: true, description: 'Bag taken near gate' });
  let row = await Incident.findById(f.incident._id).lean();
  assert.equal(row.isVerified, false, 'self-verification is ignored');
  assert.deepEqual(row.images, []);

  const admin = await h.createUser({ role: 'admin' });
  const res = await h.api().put(`/api/admin/incidents/${f.incident._id}`).set(admin.auth).send({ isVerified: true });
  assert.equal(res.status, 200);
  row = await Incident.findById(f.incident._id).lean();
  assert.equal(row.isVerified, true);
  assert.deepEqual(row.images, [`api/media/${f.photo.publicId}`]);
  const open = await h.api().get(`/api/media/${f.photo.publicId}`).buffer(true);
  assert.equal(open.status, 200, 'a verified photo is public');
  assert.equal(open.headers['cache-control'], 'public, max-age=3600');
  assert.equal((await h.api().get(`/api/media/${f.audio.publicId}`)).status, 401, 'audio stays private');

  await h.api().put(`/api/admin/incidents/${f.incident._id}`).set(admin.auth).send({ isVerified: false });
  assert.deepEqual((await Incident.findById(f.incident._id).lean()).images, []);
  assert.equal((await h.api().get(`/api/media/${f.photo.publicId}`)).status, 401, 'hidden again when unverified');
});

test('deleting a report deletes its stored files', async () => {
  const f = await chatReport();
  const admin = await h.createUser({ role: 'admin' });
  assert.ok(await incidentMedia.totalBytes() > 0);
  assert.equal((await h.api().delete(`/api/admin/incidents/${f.incident._id}`).set(admin.auth)).status, 200);
  assert.equal(await incidentMedia.totalBytes(), 0);
});
