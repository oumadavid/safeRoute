/**
 * Voice notes on a WhatsApp incident report (Sprint 6).
 *   - Accepted only as WhatsApp voice notes (Ogg, checked by content), at most AUDIO.maxBytes and
 *     AUDIO.maxSeconds (the duration is read from the file), AUDIO.perReport per report.
 *   - Transcribed in the background (services/transcription.js). The transcript is kept on the report
 *     (up to TRANSCRIPT_MAX_CHARS), labelled machine-generated and unverified; when the report has no
 *     text, its first characters become the description. A failed or switched-off transcription
 *     leaves the audio and the description "Voice note: transcript unavailable."
 *   - The first voice note a student sends while a provider is configured gets a one-time notice
 *     that the audio goes to that provider.
 *   - Audio is deleted after AUDIO_RETENTION_DAYS; the transcript stays (deleteExpiredAudio).
 */
const Incident = require('../models/Incident');
const WhatsAppIdentity = require('../models/WhatsAppIdentity');
const config = require('../config/incidentIntake');
const incidentMedia = require('./incidentMedia');
const transcription = require('./transcription');
const { registerKind, onStored } = require('./incidentReportMedia');
const { oggDurationSeconds } = require('./mediaSniff');
const { voiceNotes: wording } = require('./whatsappWording');

registerKind('audio', async ({ buffer, type, identity, now }) => {
  if (!config.AUDIO.formats.includes(type.format)) return { ok: false, reason: 'not_allowed_type' };
  if (buffer.length > config.AUDIO.maxBytes) return { ok: false, reason: 'too_big_audio' };
  const seconds = oggDurationSeconds(buffer);
  if (seconds === null) return { ok: false, reason: 'unreadable_audio' };
  if (seconds > config.AUDIO.maxSeconds) return { ok: false, reason: 'too_long_audio' };

  let notice;
  if (transcription.enabled()) {
    // Once per student: claimed atomically, so two voice notes at once give one notice.
    const first = await WhatsAppIdentity.findOneAndUpdate(
      { _id: identity._id, transcriptionNoticeAt: { $exists: false } },
      { $set: { transcriptionNoticeAt: now } }
    );
    if (first) notice = wording.notice(transcription.providerName(), config.audioRetentionDays());
  }
  return { ok: true, notice, extra: { 'media.$.durationSec': Math.round(seconds * 10) / 10, 'media.$.transcriptStatus': 'pending' } };
});

/** Rebuild the report's transcript and (for a report without text) description from its voice notes. */
async function refreshTranscript(incidentId) {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const doc = await Incident.findById(incidentId).select('+media +transcript descriptionSource transcriptRev').lean();
    if (!doc) return;
    const voices = (doc.media || []).filter((m) => m.kind === 'audio' && m.transcriptStatus)
      .sort((a, b) => new Date(a.storedAt || 0) - new Date(b.storedAt || 0));
    if (!voices.length) return;
    const done = voices.filter((v) => v.transcriptStatus === 'done' && v.transcript);
    const pending = voices.some((v) => v.transcriptStatus === 'pending');
    const transcript = done.map((v, i) => (done.length > 1 ? `[Voice note ${i + 1}] ${v.transcript}` : v.transcript))
      .join('\n').slice(0, config.TRANSCRIPT_MAX_CHARS);
    const set = { transcriptStatus: done.length ? 'done' : (pending ? 'pending' : 'unavailable'), updatedAt: new Date() };
    if (done.length) set.transcript = transcript;
    if (doc.descriptionSource !== 'text') {
      set.descriptionSource = 'voice';
      set.description = (done.length
        ? `${wording.descriptionLabel} ${transcript.replace(/\n/g, ' ')}`
        : (pending ? wording.descriptionPending : wording.descriptionUnavailable)).slice(0, config.DESCRIPTION_MAX_CHARS);
    }
    const res = await Incident.updateOne(
      { _id: incidentId, transcriptRev: doc.transcriptRev ? doc.transcriptRev : { $in: [0, null] } },
      { $set: set, $inc: { transcriptRev: 1 } }
    );
    if (res.matchedCount) return;
  }
  console.warn('[voice-notes] transcript refresh gave up after retries');
}

onStored('audio', async ({ incidentId, sourceKey, buffer }) => {
  await refreshTranscript(incidentId); // "transcribing" until the result is in
  const result = await transcription.transcribe(buffer, { contentType: 'audio/ogg' });
  await Incident.updateOne(
    { _id: incidentId, 'media.sourceKey': sourceKey },
    { $set: result.status === 'done'
      ? { 'media.$.transcriptStatus': 'done', 'media.$.transcript': result.text.slice(0, config.TRANSCRIPT_MAX_CHARS) }
      : { 'media.$.transcriptStatus': 'unavailable', 'media.$.transcriptReason': result.reason } }
  );
  await refreshTranscript(incidentId);
});

/**
 * Delete voice notes older than the retention period (AUDIO_RETENTION_DAYS, default 30). The file goes;
 * the transcript stays. Run by the watcher. Returns how many were deleted.
 */
async function deleteExpiredAudio(now = new Date()) {
  const cutoff = new Date(now.getTime() - config.audioRetentionDays() * 24 * 60 * 60 * 1000);
  const incidents = await Incident.find({ media: { $elemMatch: { kind: 'audio', status: 'stored', storedAt: { $lt: cutoff } } } })
    .select('+media').limit(100).lean();
  let count = 0;
  for (const incident of incidents) {
    for (const item of incident.media.filter((m) => m.kind === 'audio' && m.status === 'stored' && m.storedAt < cutoff)) {
      await incidentMedia.remove(item.fileId);
      await Incident.updateOne(
        { _id: incident._id },
        {
          $set: { 'media.$[v].status': 'deleted', 'media.$[v].deletedAt': now, 'media.$[v].deletedReason': 'retention' },
          $unset: { 'media.$[v].fileId': '', 'media.$[v].publicId': '' },
        },
        { arrayFilters: [{ 'v.sourceKey': item.sourceKey }] }
      );
      count += 1;
    }
  }
  if (count) console.log(`[voice-notes] deleted ${count} voice note(s) past retention`);
  return count;
}

module.exports = {
  deleteExpiredAudio,
  refreshTranscript,
};
