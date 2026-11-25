/**
 * Every line SafeRoute sends on WhatsApp in reply to a command, and the opt-in terms people agree to.
 *
 * PLACEHOLDER WORDING. Vanessa's agreed text replaces these strings unchanged (CONTRIBUTING.md:
 * "Vanessa's agreed wording is the text that ships"). When the text changes, bump WORDING_VERSION:
 * the version and the exact terms are stored with every opt-in and opt-out.
 *
 * Keep each reply under 400 characters (the message log limit).
 */
const WORDING_VERSION = 'placeholder-v1';

// What a person agrees to when they opt in. Stored word for word in the consent log.
const OPT_IN_TERMS = 'PLACEHOLDER: I agree to receive SafeRoute safety messages on WhatsApp, such as alerts when a student I support misses a check-in or asks for help. I can send STOP at any time to stop them.';

const ACK = 'SafeRoute received this. No commands are available on this number yet.';

const replies = {
  help: 'PLACEHOLDER: SafeRoute commands: LINK <code> to connect, START to receive safety messages, STOP to stop them, HELP for this list.',
  unknown: `${ACK} PLACEHOLDER: Send HELP for the commands.`,
  optedIn: 'PLACEHOLDER: You will now receive SafeRoute safety messages on WhatsApp. Send STOP at any time to stop.',
  alreadyOptedIn: 'PLACEHOLDER: You already receive SafeRoute safety messages. Send STOP to stop.',
  optedOut: 'PLACEHOLDER: You will no longer receive SafeRoute messages on WhatsApp. Send START to receive them again.',
  linkedUser: (firstName) => `PLACEHOLDER: This WhatsApp is now connected to the SafeRoute account of ${firstName || 'your account'}. You will receive safety messages here. Send STOP at any time to stop.`,
  linkedContact: (studentFirstName) => `PLACEHOLDER: You are now connected as an emergency contact for ${studentFirstName || 'a SafeRoute user'}. You will receive their safety alerts here. Send STOP at any time to stop.`,
  // One line for every refusal (wrong, expired, used, revoked code, or too many tries): never says which.
  linkRefused: 'PLACEHOLDER: That code did not work. Ask for a new code in the SafeRoute app and send LINK followed by the code.',
};

/**
 * The message a student forwards to a contact (by SMS, WhatsApp or any app) to invite them.
 * Shown in the app, never sent by SafeRoute.
 */
const inviteShareText = ({ studentFirstName, command, waLink, botNumber }) => [
  `PLACEHOLDER: ${studentFirstName || 'A SafeRoute user'} added you as an emergency contact on SafeRoute.`,
  `To get their safety alerts on WhatsApp, send ${command} to ${botNumber || 'the SafeRoute WhatsApp number'}${waLink ? ` (or open ${waLink})` : ''}.`,
  `By sending it you agree: ${OPT_IN_TERMS}`,
].join(' ');

/**
 * Free-form check-in messages to a contact, used inside the contact's 24-hour window when no
 * approved template is configured for that event. Same meaning as the templates in whatsappTemplates.js.
 */
const contactAlerts = {
  started: ({ studentName, place, deadline }) => `PLACEHOLDER: ${studentName} started walking to ${place} and expects to arrive by ${deadline}. SafeRoute will tell you when they arrive.`,
  arrived: ({ studentName, place }) => `PLACEHOLDER: ${studentName} arrived safely at ${place}.`,
  arrived_late: ({ studentName, place }) => `PLACEHOLDER: Update: ${studentName} has now arrived safely at ${place}, after their check-in time.`,
  cancelled: ({ studentName, place }) => `PLACEHOLDER: ${studentName} cancelled their walk to ${place}. No arrival message will follow.`,
  not_arrived: ({ studentName, place }) => `PLACEHOLDER: ${studentName} has not arrived at ${place} and missed their safety check-in. Please try to reach them.`,
};

const EVENT_LABEL = {
  started: 'that you started walking',
  arrived: 'that you arrived',
  arrived_late: 'that you arrived late',
  cancelled: 'that you cancelled',
  not_arrived: 'that you have not arrived',
};

/** Notes to the student on WhatsApp about their own check-in. */
const studentNotes = {
  notReached: (event, names) => `PLACEHOLDER: We could not tell ${names.join(', ')} on WhatsApp ${EVENT_LABEL[event] || ''}. Please let them know another way.`,
  expired: (place) => `PLACEHOLDER: Your check-in for ${place} ended and your contacts have been alerted. If you are safe, send ARRIVED.`,
};

module.exports = {
  ACK,
  OPT_IN_TERMS,
  WORDING_VERSION,
  contactAlerts,
  studentNotes,
  inviteShareText,
  replies,
};
