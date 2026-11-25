/**
 * What WhatsAppMessage.phone holds for every provider: the sender's WhatsApp identity,
 * without the `whatsapp:` prefix.
 *
 * - A phone number is stored as E.164 digits with no `+`:
 *     Meta   "254712345678"            -> "254712345678"
 *     Twilio "whatsapp:+254712345678"  -> "254712345678"
 * - A business-scoped user id (BSUID) is stored as Twilio sent it:
 *     Twilio "whatsapp:KE.3690423947798358" -> "KE.3690423947798358"
 *   WhatsApp users with a username who have not contacted the business before arrive with a
 *   BSUID instead of a phone number: a two-letter country code, a dot, then up to 128
 *   alphanumeric characters, with `ENT.` after the country code for a parent BSUID.
 *   It is an address, not a number, so its digits must never be read as a phone number.
 *
 * Local formats such as "0712..." are not converted; both providers send international numbers.
 */
const BSUID = /^[A-Za-z]{2}\.(?:ENT\.)?[A-Za-z0-9]{1,128}$/;

function normalizePhone(value) {
  return String(value || '').replace(/\D/g, '');
}

function stripWhatsAppPrefix(value) {
  return String(value || '').trim().replace(/^whatsapp:/i, '');
}

function isBsuid(value) {
  return BSUID.test(stripWhatsAppPrefix(value));
}

/**
 * A sender from a Twilio `From` field: phone digits for a phone number, the BSUID as-is for a
 * BSUID, or '' for anything else (the message is then not stored or answered).
 */
function normalizeSender(value) {
  const address = stripWhatsAppPrefix(value);
  if (BSUID.test(address)) return address;
  if (/^\+?[\d\s().-]+$/.test(address)) return normalizePhone(address);
  return '';
}

/**
 * Twilio channel address for a stored sender: `whatsapp:<BSUID>` for a BSUID,
 * `whatsapp:+<digits>` for a phone number, or '' when there is nothing usable.
 */
function twilioAddress(value) {
  const address = stripWhatsAppPrefix(value);
  if (BSUID.test(address)) return `whatsapp:${address}`;
  const digits = normalizePhone(address);
  return digits ? `whatsapp:+${digits}` : '';
}

module.exports = {
  isBsuid,
  normalizePhone,
  normalizeSender,
  twilioAddress,
};
