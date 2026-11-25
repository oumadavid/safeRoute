/**
 * The one phone format stored in WhatsAppMessage.phone for every provider:
 * the E.164 number as digits only, with no `+` and no `whatsapp:` prefix.
 *   Meta   "254712345678"            -> "254712345678"
 *   Twilio "whatsapp:+254712345678"  -> "254712345678"
 * Local formats such as "0712..." are not converted; both providers send international numbers.
 */
function normalizePhone(value) {
  return String(value || '').replace(/\D/g, '');
}

/** Twilio channel address for a stored number: `whatsapp:+<digits>`, or '' when there are no digits. */
function twilioAddress(value) {
  const digits = normalizePhone(value);
  return digits ? `whatsapp:+${digits}` : '';
}

module.exports = {
  normalizePhone,
  twilioAddress,
};
