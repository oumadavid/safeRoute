/**
 * What a file really is, from its first bytes ("magic bytes"), never from its name or the type the
 * sender claimed. Used for media sent on WhatsApp (Sprint 6).
 */

const startsWith = (buf, bytes, offset = 0) => buf.length >= offset + bytes.length
  && bytes.every((b, i) => buf[offset + i] === b);
const ascii = (s) => [...Buffer.from(s, 'latin1')];

/** { kind: 'image' | 'audio', format } or null when the content is not a format we accept. */
function sniff(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 12) return null;
  if (startsWith(buf, [0xff, 0xd8, 0xff])) return { kind: 'image', format: 'jpeg', contentType: 'image/jpeg' };
  if (startsWith(buf, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return { kind: 'image', format: 'png', contentType: 'image/png' };
  if (startsWith(buf, ascii('GIF87a')) || startsWith(buf, ascii('GIF89a'))) return { kind: 'image', format: 'gif', contentType: 'image/gif' };
  if (startsWith(buf, ascii('OggS'))) return { kind: 'audio', format: 'ogg', contentType: 'audio/ogg' };
  return null;
}

/**
 * Duration of an Ogg Opus or Ogg Vorbis file in seconds, from the last page's granule position.
 * Returns null when it cannot be read (the caller then refuses the file).
 */
function oggDurationSeconds(buf) {
  if (!Buffer.isBuffer(buf) || !startsWith(buf, ascii('OggS'))) return null;
  let rate = null;
  const head = buf.subarray(0, Math.min(buf.length, 512));
  const opus = head.indexOf('OpusHead', 0, 'latin1');
  if (opus >= 0) rate = 48000;
  const vorbis = head.indexOf('\x01vorbis', 0, 'latin1');
  if (rate === null && vorbis >= 0 && vorbis + 16 <= head.length) rate = head.readUInt32LE(vorbis + 12);
  if (!rate) return null;

  const last = buf.lastIndexOf('OggS', buf.length - 1, 'latin1');
  if (last < 0 || last + 14 > buf.length) return null;
  const granule = buf.readBigInt64LE(last + 6);
  if (granule < 0n) return null;
  return Number(granule) / rate;
}

module.exports = {
  oggDurationSeconds,
  sniff,
};
