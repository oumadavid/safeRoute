/**
 * Incident reports from WhatsApp (Sprint 6), in one place. Change the numbers here.
 *
 * Storage is MongoDB GridFS. The free Atlas tier holds 512 MB in total (data and files together),
 * so TOTAL_MEDIA_BYTES stays well under it; raise it only with a bigger cluster.
 */
const MB = 1024 * 1024;
const MINUTE = 60 * 1000;

const days = (name, fallback) => {
  const value = Number(process.env[name]);
  return Number.isFinite(value) && value > 0 ? value : fallback;
};

module.exports = {
  // Reports one student can start per rolling hour (cancelled reports count too).
  REPORTS_PER_HOUR: 5,
  // Photos, voice notes and a location pin sent this long after REPORT attach to that report.
  ATTACH_WINDOW_MS: 10 * MINUTE,
  // CANCEL REPORT works this long after REPORT. Nearby users are alerted only after it.
  CANCEL_WINDOW_MS: 5 * MINUTE,
  // A location from the app or a live share this recent is used when no pin is sent.
  FRESH_LOCATION_MS: 15 * MINUTE,
  // Nearby alerts are not sent for reports older than this (e.g. after downtime).
  NEARBY_ALERT_MAX_AGE_MS: 60 * MINUTE,

  PHOTO: {
    maxBytes: 5 * MB, // same cap as app uploads
    formats: ['jpeg', 'png', 'gif'], // same types as app uploads, checked by content, not name
    perReport: 5,
  },
  AUDIO: {
    maxBytes: 10 * MB,
    maxSeconds: 5 * 60,
    formats: ['ogg'], // WhatsApp voice notes are Ogg (Opus); the duration is read from the file
    perReport: 3,
  },
  // All stored report media together (GridFS). New files are refused once this is reached.
  TOTAL_MEDIA_BYTES: 400 * MB,
  // How long to wait for a media download.
  DOWNLOAD_TIMEOUT_MS: 15 * 1000,

  // Voice notes are deleted after this many days; the transcript stays. Env: AUDIO_RETENTION_DAYS.
  audioRetentionDays: () => days('AUDIO_RETENTION_DAYS', 30),

  TRANSCRIPT_MAX_CHARS: 5000,
  DESCRIPTION_MAX_CHARS: 500,
  TRANSCRIPTION_TIMEOUT_MS: 60 * 1000,
};
