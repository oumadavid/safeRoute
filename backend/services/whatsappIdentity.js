const WhatsAppIdentity = require('../models/WhatsAppIdentity');

const WINDOW_MS = 24 * 60 * 60 * 1000;

function isDuplicate(err) {
  return Boolean(err && err.code === 11000);
}

/** True while the 24-hour window after the person's last message is open. */
function windowOpen(identity, now = new Date()) {
  const last = identity && identity.lastInboundAt ? new Date(identity.lastInboundAt).getTime() : 0;
  return last > 0 && now.getTime() - last < WINDOW_MS;
}

/**
 * Find or create the identity for an inbound sender and record that they just wrote.
 * `bsuid` and `phone` are as stored (no `whatsapp:` prefix, phone as E.164 digits).
 * A BSUID match wins over a phone match. A phone is only added when no other identity has it.
 */
async function resolveIdentity({ provider, bsuid, phone, profileName, at = new Date() }) {
  if (!bsuid && !phone) return null;

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const or = [];
    if (bsuid) or.push({ bsuid });
    if (phone) or.push({ phone });
    const matches = await WhatsAppIdentity.find({ $or: or }).lean();
    const byBsuid = bsuid && matches.find((m) => m.bsuid === bsuid);
    const byPhone = phone && matches.find((m) => m.phone === phone);
    const existing = byBsuid || byPhone;

    const set = {};
    if (profileName) set.profileName = String(profileName).slice(0, 80);

    try {
      if (!existing) {
        const created = await WhatsAppIdentity.create({
          provider,
          ...(bsuid ? { bsuid } : {}),
          ...(phone ? { phone } : {}),
          ...set,
          lastInboundAt: at,
        });
        return created.toObject();
      }
      if (bsuid && !existing.bsuid) set.bsuid = bsuid;
      // Add the phone to the BSUID identity unless a different identity already holds it.
      if (phone && !existing.phone && (!byPhone || String(byPhone._id) === String(existing._id))) set.phone = phone;
      return await WhatsAppIdentity.findOneAndUpdate(
        { _id: existing._id },
        { $set: set, $max: { lastInboundAt: at } },
        { new: true }
      ).lean();
    } catch (err) {
      if (!isDuplicate(err)) throw err;
      // Two deliveries raced to create the same person; read again.
    }
  }
  throw new Error('Could not resolve WhatsApp identity');
}

/** Where to send to this person: the phone when known, otherwise the BSUID. */
function sendAddress(identity) {
  if (!identity) return '';
  return identity.phone || identity.bsuid || '';
}

module.exports = {
  WINDOW_MS,
  resolveIdentity,
  sendAddress,
  windowOpen,
};
