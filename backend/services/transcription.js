/**
 * Speech-to-text for voice notes in WhatsApp incident reports (Sprint 6).
 *
 * TRANSCRIPTION_PROVIDER: 'none' (default: nothing leaves the server; voice notes read
 * "transcript unavailable") or 'openai' (needs OPENAI_API_KEY; model OPENAI_TRANSCRIBE_MODEL,
 * default gpt-4o-mini-transcribe). The audio is sent to that provider. Transcripts are
 * machine-generated and unverified; quality for Swahili and Sheng has not been tested.
 * Returns { status: 'done', text, provider } or { status: 'unavailable', reason }. Never throws.
 */
const axios = require('axios');
const config = require('../config/incidentIntake');

const provider = () => String(process.env.TRANSCRIPTION_PROVIDER || 'none').trim().toLowerCase();

/** Whether voice notes are actually sent to a provider (drives the one-time notice). */
function enabled() {
  return provider() === 'openai' && Boolean(process.env.OPENAI_API_KEY);
}

function providerName() {
  return provider() === 'openai' ? 'OpenAI' : null;
}

async function transcribe(buffer, { contentType = 'audio/ogg', filename = 'voice-note.ogg' } = {}) {
  if (!enabled()) return { status: 'unavailable', reason: provider() === 'none' ? 'not_configured' : 'not_configured_key' };
  try {
    const form = new FormData();
    form.append('file', new Blob([buffer], { type: contentType }), filename);
    form.append('model', process.env.OPENAI_TRANSCRIBE_MODEL || 'gpt-4o-mini-transcribe');
    form.append('response_format', 'json');
    const res = await axios.post('https://api.openai.com/v1/audio/transcriptions', form, {
      headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}` },
      timeout: config.TRANSCRIPTION_TIMEOUT_MS,
      maxBodyLength: config.AUDIO.maxBytes + 1024 * 1024,
    });
    const text = String((res.data && res.data.text) || '').replace(/\s+/g, ' ').trim();
    if (!text) return { status: 'unavailable', reason: 'empty' };
    return { status: 'done', text, provider: 'openai' };
  } catch (err) {
    console.error('[transcription] failed:', (err.response && err.response.status) || '', String(err.message).slice(0, 200));
    return { status: 'unavailable', reason: 'provider_error' };
  }
}

module.exports = {
  enabled,
  provider,
  providerName,
  transcribe,
};
