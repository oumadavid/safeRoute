// Small fake files with real magic bytes, for the WhatsApp media tests.

/** A "JPEG": the JPEG signature followed by filler, `size` bytes long. */
function jpeg(size = 2048) {
  const buf = Buffer.alloc(Math.max(size, 16), 0x20);
  Buffer.from([0xff, 0xd8, 0xff, 0xe0]).copy(buf, 0);
  return buf;
}

function png(size = 2048) {
  const buf = Buffer.alloc(Math.max(size, 16), 0x20);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(buf, 0);
  return buf;
}

function oggPage(headerType, granule, payload) {
  const head = Buffer.alloc(27);
  head.write('OggS', 0, 'latin1');
  head[4] = 0;
  head[5] = headerType;
  head.writeBigInt64LE(BigInt(granule), 6);
  head.writeUInt32LE(1, 14); // serial
  head[26] = 1; // one segment
  return Buffer.concat([head, Buffer.from([Math.min(payload.length, 255)]), payload]);
}

/** An Ogg Opus "voice note" lasting `seconds`, padded to about `size` bytes. */
function oggOpus(seconds = 10, size = 4096) {
  const first = oggPage(0x02, 0, Buffer.concat([Buffer.from('OpusHead', 'latin1'), Buffer.from([1, 1, 0x38, 0x01, 0x80, 0xbb, 0, 0, 0, 0, 0])]));
  const lastPayload = Buffer.alloc(32, 0x11);
  const last = oggPage(0x04, Math.round(seconds * 48000), lastPayload);
  const fillerSize = Math.max(0, size - first.length - last.length);
  return Buffer.concat([first, Buffer.alloc(fillerSize, 0x22), last]);
}

/** Text pretending to be a photo (e.g. a file renamed to photo.jpg). */
function notAnImage() {
  return Buffer.from('<html><body>This is not a picture, just a renamed file.</body></html>', 'utf8');
}

module.exports = { jpeg, notAnImage, oggOpus, png };
