/**
 * Every line SafeRoute sends on WhatsApp in reply to a command, and the opt-in terms people agree to.
 *
 * PLACEHOLDER WORDING. Vanessa's agreed text replaces these strings unchanged (CONTRIBUTING.md:
 * "Vanessa's agreed wording is the text that ships"). When the text changes, bump WORDING_VERSION:
 * the version and the exact terms are stored with every opt-in and opt-out.
 *
 * Keep each reply under 400 characters (the message log limit).
 */
const WORDING_VERSION = 'placeholder-v2';

// What a person agrees to when they opt in. Stored word for word in the consent log.
const OPT_IN_TERMS = 'PLACEHOLDER: I agree to receive SafeRoute safety messages on WhatsApp, such as alerts when a student I support misses a check-in or asks for help. I can send STOP at any time to stop them. Voice notes I send to report an incident may be sent to a speech-to-text provider to make a machine-generated transcript.';

const ACK = 'SafeRoute received this. No commands are available on this number yet.';

const replies = {
  help: 'PLACEHOLDER: WALK 20 to hostel tell Mum, ARRIVED, EXTEND 15, CANCEL, STATUS. SOS sends an SOS; CLOSE SOS ends it. REPORT <what happened>, then photos, a voice note or a location; CANCEL REPORT. Checked on: SAFE, NEED HELP, CALL ME. Contacts: CHECK ON <name>; ON MY WAY, REACHED, SECURITY. LINK <code>, START, STOP, HELP.',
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
  not_arrived: ({ studentName, place }) => `PLACEHOLDER: ${studentName} has not arrived at ${place} and missed their safety check-in. Please try to reach them. Reply ON MY WAY, REACHED or SECURITY.`,
  sos: ({ studentName, mapLink }) => `PLACEHOLDER: SOS: ${studentName} needs help. ${mapLink ? `Location: ${mapLink}` : 'They did not share a map pin.'} Reply ON MY WAY, REACHED or SECURITY. In danger, call 999 or 112.`,
  // Attributed to the contact who said it; never a claim that the student is safe.
  contact_reached: ({ responderName, studentName }) => `PLACEHOLDER: ${responderName} says they have reached ${studentName}.`,
  safe: ({ studentName }) => `PLACEHOLDER: ${studentName} says they are safe. Their SOS is closed.`,
  // Welfare check (Sprint 5).
  welfare_answer: ({ answerText }) => `PLACEHOLDER: ${answerText}`.slice(0, 400),
  welfare_late_answer: ({ answerText }) => `PLACEHOLDER: Update on the safety check: ${answerText}`.slice(0, 400),
  welfare_no_reply: ({ studentName, minutes }) => `PLACEHOLDER: No reply from ${studentName} within ${minutes} minutes. Their other contacts have been told. Please try to reach them. Reply ON MY WAY, REACHED or SECURITY. In danger, call 999 or 112.`,
  welfare_escalation: ({ requesterName, studentName, minutes }) => `PLACEHOLDER: ${requesterName} asked SafeRoute to check on ${studentName} and there was no reply within ${minutes} minutes. Please try to reach them. Reply ON MY WAY, REACHED or SECURITY. In danger, call 999 or 112.`,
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

const REASON_LINE = {
  whatsapp: 'on WhatsApp',
  not_linked: 'not on WhatsApp',
  not_opted_in: 'has not opted in on WhatsApp',
  opted_out: 'has stopped WhatsApp messages',
  outside_window: 'has not messaged SafeRoute in the last 24 hours',
  template_not_configured: 'cannot be messaged on WhatsApp yet',
  pending: 'being told on WhatsApp',
};

// What a contact's reply was about, in the student's and admins' notes.
const TARGET_LABEL = { sos: 'SOS', checkin: 'missed check-in', welfare: 'safety check with no reply' };
const YOUR_TARGET = { sos: 'your SOS', checkin: 'your missed check-in', welfare: 'your safety check' };

const RESPONSE_LABEL = {
  on_my_way: 'on your way',
  reached: 'that you reached',
  call_security: 'that you asked for security for',
};
const COMMAND_WORD = { on_my_way: 'ON MY WAY', reached: 'REACHED', call_security: 'SECURITY' };

/** Replies to a contact's ON MY WAY / REACHED / SECURITY. */
const contactReplies = {
  recorded: (response, studentFirstName) => (response === 'on_my_way'
    ? `PLACEHOLDER: Thank you. We told ${studentFirstName} you are on your way.`
    : response === 'reached'
      ? `PLACEHOLDER: Thank you. We recorded that you reached ${studentFirstName} and told them.`
      : `PLACEHOLDER: We recorded ${RESPONSE_LABEL[response]} ${studentFirstName}.`),
  noAlert: 'PLACEHOLDER: There is no open alert for you to answer.',
  choiceExpired: 'PLACEHOLDER: That list has expired. Send your reply again without a number to get a new list.',
  alertClosed: (label) => `PLACEHOLDER: ${label || 'That alert'} is already closed.`,
  optionLabel: (targetType, studentFirstName) => `${studentFirstName} (${TARGET_LABEL[targetType] || 'alert'})`,
  choose: (response, labels) => `PLACEHOLDER: You have more than one open alert. Reply ${COMMAND_WORD[response]} and a number: ${labels.map((l, i) => `${i + 1} ${l}`).join(', ')}.`.slice(0, 400),
};

const RESPONSE_PHRASE = {
  on_my_way: 'is on their way to you',
  reached: 'says they have reached you',
  call_security: 'asked for campus security',
};

/** What a contact's reply produces for the student, admins and (SECURITY) the contact. */
const contactReplyNotes = {
  studentTitle: 'PLACEHOLDER: A contact answered',
  toStudent: (contactName, response, targetType) => `PLACEHOLDER: ${contactName} ${RESPONSE_PHRASE[response]} (${YOUR_TARGET[targetType] || 'your alert'}).`,
  adminTitle: (response) => (response === 'call_security' ? 'PLACEHOLDER: Security requested' : 'PLACEHOLDER: Contact reached a student'),
  toAdmin: (contactName, studentName, response, targetType) => (response === 'call_security'
    ? `PLACEHOLDER: ${contactName} asked for campus security for ${studentName} (${TARGET_LABEL[targetType] || 'alert'}).`
    : targetType === 'welfare'
      ? `PLACEHOLDER: ${contactName} says they have reached ${studentName}. The safety check stays unanswered until ${studentName} answers it.`
      : `PLACEHOLDER: ${contactName} says they have reached ${studentName}. The SOS stays open until ${studentName} confirms they are safe or an admin closes it.`),
  securityNumber: (number) => `PLACEHOLDER: Campus security: ${number}. If someone is in danger, also call 999 or 112.`,
  // Never a placeholder number.
  securityNotConfigured: 'PLACEHOLDER: The campus security number is not set up in SafeRoute yet. If someone is in danger, call 999 or 112.',
};

/** Closing an SOS: the student's CLOSE SOS on WhatsApp, or an admin. */
const sosNotes = {
  safeConfirmed: 'PLACEHOLDER: Glad you are safe. Your SOS is closed and the contacts who got it are being told.',
  noActiveSos: 'PLACEHOLDER: You have no SOS open.',
  safeNotYours: 'PLACEHOLDER: Only the person who sent the SOS can close it, from their own connected WhatsApp or the app.',
  closedByAdminTitle: 'PLACEHOLDER: Your SOS was closed',
  closedByAdmin: 'PLACEHOLDER: A SafeRoute admin closed your SOS. If you still need help, call 999 or 112, or press SOS again.',
};

/** Welfare check (Sprint 5): CHECK from a contact, and the student's SAFE / NEED HELP / CALL ME. */
const welfare = {
  // One line for a stranger, someone else's contact, or a contact who has not opted in: never says which.
  notAllowed: 'PLACEHOLDER: You can only check on someone who saved you as an emergency contact on SafeRoute and connected you on WhatsApp.',
  // Neutral: the student switched checks off. Never says why.
  notAvailable: (name) => `PLACEHOLDER: Safety checks are not available for ${name}. If you are worried, call them, or call 999 or 112 in an emergency.`,
  unknownName: (asked, names) => `PLACEHOLDER: I could not find "${asked}". You can check on: ${names.join(', ')}. Send CHECK ON and a name.`.slice(0, 400),
  choose: (labels) => `PLACEHOLDER: Who should we check on? Reply CHECK and a number: ${labels.map((l, i) => `${i + 1} ${l}`).join(', ')}.`.slice(0, 400),
  choiceExpired: 'PLACEHOLDER: That list has expired. Send CHECK again to get a new one.',
  alreadyRunning: (name) => `PLACEHOLDER: A safety check on ${name} is already running. Try again in a few minutes, or call them.`,
  tooManyFromYou: (name) => `PLACEHOLDER: You have checked on ${name} several times in the last hour. Try again later, or call them. In danger, call 999 or 112.`,
  tooManyForStudent: (name) => `PLACEHOLDER: ${name} has had several safety checks in the last hour. Try again later, or call them. In danger, call 999 or 112.`,
  // The same whatever channel reached the student: never hints at their WhatsApp status.
  started: (name, minutes) => `PLACEHOLDER: We asked ${name} if they are safe. We will tell you their answer, or tell you if they do not answer within ${minutes} minutes.`,

  // To the student.
  question: (requesterName) => `PLACEHOLDER: ${requesterName} asked SafeRoute to check on you. Are you safe? Reply SAFE, NEED HELP or CALL ME.`,
  appTitle: 'PLACEHOLDER: Someone is checking on you',
  appMessage: (requesterName) => `PLACEHOLDER: ${requesterName} asked if you are safe. Open SafeRoute to answer.`,
  noReplyAppTitle: 'PLACEHOLDER: Your contacts were told you did not answer',
  noReplyAppMessage: (requesterName) => `PLACEHOLDER: You did not answer ${requesterName}'s safety check, so your other contacts were told. If you are safe, answer now.`,
  answered: (answer, names) => (answer === 'safe'
    ? `PLACEHOLDER: Thank you. We told ${names} you are safe.`
    : `PLACEHOLDER: We asked ${names} to call you.`).slice(0, 400),
  sosStillOpen: 'PLACEHOLDER: Your SOS is still open. Reply CLOSE SOS to end it.',
  needHelpSent: (live) => `PLACEHOLDER: We have sent an SOS to your contacts${live ? ' with your live location' : ''}. If you are in danger, call 999 or 112.${live ? '' : ' Open SafeRoute to share your location.'}`,
  needHelpAlreadyOpen: 'PLACEHOLDER: Your SOS is already open and your contacts have been alerted. If you are in danger, call 999 or 112.',
  nothingOpen: 'PLACEHOLDER: No one is checking on you right now.',
  notStudent: 'PLACEHOLDER: SAFE, NEED HELP and CALL ME are for the person being checked on, from their own connected WhatsApp.',

  // What the requester (and, late, the other contacts) hear about the answer.
  answerText: ({ answer, studentName, phone, sosOpened }) => (answer === 'safe'
    ? `${studentName} says they are safe.`
    : answer === 'call_me'
      ? `${studentName} asks you to call them${phone ? ` on ${phone}` : ''}.`
      : `${studentName} says they need help. ${sosOpened ? 'An SOS has gone to their contacts.' : 'Their SOS is open.'} In danger, call 999 or 112.`),

  // Inbox notes.
  adminNoReplyTitle: 'PLACEHOLDER: Welfare check: no reply',
  adminNoReply: (requesterName, studentName, minutes) => `PLACEHOLDER: ${requesterName} checked on ${studentName}, who did not answer within ${minutes} minutes. Their other contacts were told.`,
};

// Every report confirmation ends with this line (Sprint 6).
const EMERGENCY_LINE = 'For an emergency, send SOS or call 999.';

const TYPE_LABEL = {
  theft: 'theft',
  fire_hazard: 'fire',
  medical_emergency: 'medical',
  suspicious_activity: 'suspicious activity',
  vandalism: 'vandalism',
  unauthorized_access: 'break-in',
  other: 'other',
};

/** Incident reports on WhatsApp (Sprint 6): REPORT, photos, voice notes, a location pin, CANCEL REPORT. */
const reports = {
  EMERGENCY_LINE,
  notStudent: 'PLACEHOLDER: Reporting on WhatsApp is for SafeRoute users who connected this WhatsApp to their account. Report in the app instead.',
  notOptedIn: `PLACEHOLDER: Turn on SafeRoute messages first (send START), then send REPORT again. ${EMERGENCY_LINE}`,
  saved: ({ type, hasLocation, attachMinutes, cancelMinutes }) => [
    `PLACEHOLDER: Report saved (${TYPE_LABEL[type] || 'other'}, unverified).`,
    hasLocation ? 'We added your recent location.' : `We have no recent location: send a location pin within ${attachMinutes} min.`,
    `Photos or a voice note sent within ${attachMinutes} min are added.`,
    `Reply CANCEL REPORT within ${cancelMinutes} min to withdraw it.`,
    EMERGENCY_LINE,
  ].join(' '),
  tooMany: `PLACEHOLDER: You have sent several reports in the last hour. Try again later or use the app. ${EMERGENCY_LINE}`,
  cancelled: `PLACEHOLDER: Your report was withdrawn and its details deleted. ${EMERGENCY_LINE}`,
  cancelTooLate: (minutes) => `PLACEHOLDER: That report is more than ${minutes} minutes old, so it can no longer be withdrawn here. Ask a SafeRoute admin. ${EMERGENCY_LINE}`,
  nothingToCancel: 'PLACEHOLDER: You have no report to withdraw.',
  locationAdded: `PLACEHOLDER: Location added to your report. ${EMERGENCY_LINE}`,
  // Media or a pin with no report open: nothing is stored.
  sendReportFirst: (minutes) => `PLACEHOLDER: To report something, send REPORT and what happened, then photos, a voice note or a location within ${minutes} min. This was not saved. ${EMERGENCY_LINE}`,
};

const REFUSAL = {
  not_allowed_type: 'A file was not a JPEG, PNG or GIF photo or a WhatsApp voice note, so it was not saved.',
  too_big: 'A file was too big, so it was not saved.',
  too_big_photo: 'A photo was larger than 5 MB, so it was not saved.',
  too_big_audio: 'A voice note was too big, so it was not saved.',
  too_long_audio: (max) => `A voice note was longer than ${max} minutes, so it was not saved.`,
  unreadable_audio: 'A voice note could not be read, so it was not saved.',
  too_many_photos: (max) => `Your report already has ${max} photos; the extra one was not saved.`,
  too_many_audio: (max) => `Your report already has ${max} voice notes; the extra one was not saved.`,
  storage_full: 'Report storage is full right now, so a file was not saved.',
  download_failed: 'We could not download a file. Please send it again.',
};

/** One message after photos / voice notes were checked: what was added, what was refused, and why. */
function mediaResults(results, { photoMax, audioMax, audioMaxMinutes }) {
  const photos = results.filter((r) => r.ok && r.kind === 'image').length;
  const voices = results.filter((r) => r.ok && r.kind === 'audio').length;
  const lines = [];
  if (photos) lines.push(photos === 1 ? 'Photo added to your report.' : `${photos} photos added to your report.`);
  if (voices) lines.push(voices === 1 ? 'Voice note added to your report.' : `${voices} voice notes added to your report.`);
  for (const r of results.filter((x) => x.notice)) lines.push(r.notice);
  for (const r of results.filter((x) => !x.ok)) {
    if (r.reason === 'too_many') lines.push(r.kind === 'audio' ? REFUSAL.too_many_audio(audioMax) : REFUSAL.too_many_photos(photoMax));
    else if (r.reason === 'too_long_audio') lines.push(REFUSAL.too_long_audio(audioMaxMinutes));
    else lines.push(REFUSAL[r.reason] || REFUSAL.download_failed);
  }
  return `PLACEHOLDER: ${[...new Set(lines)].join(' ')} ${EMERGENCY_LINE}`;
}

/** Voice notes on a report (Sprint 6). */
const voiceNotes = {
  // Sent once, with the first voice note while a transcription provider is configured.
  notice: (provider, days) => `Voice notes are sent to ${provider || 'a speech-to-text provider'} to make a written transcript, which is machine-generated and unverified. The audio is deleted after ${days} days; the transcript is kept.`,
  // The description of a report that has only voice notes.
  descriptionLabel: 'Voice note (machine-generated, unverified):',
  descriptionPending: 'Voice note: transcribing.',
  descriptionUnavailable: 'Voice note: transcript unavailable.',
};

/** Replies to the arrival-watch commands (WALK, ARRIVED, EXTEND, CANCEL, STATUS). */
const walk = {
  usage: 'PLACEHOLDER: To start a walk: WALK 20 to hostel tell Mum (5 to 240 minutes). Then send ARRIVED, EXTEND 15, CANCEL or STATUS.',
  notLinked: 'PLACEHOLDER: Connect this WhatsApp to your SafeRoute account first: in the app, open Alert preferences, then WhatsApp.',
  badDuration: 'PLACEHOLDER: A walk can be 5 to 240 minutes. Example: WALK 20 to hostel tell Mum.',
  noContacts: 'PLACEHOLDER: Add an emergency contact in the SafeRoute app first, then send WALK again.',
  whoToTell: (names) => `PLACEHOLDER: Who should know? Example: WALK 20 to hostel tell ${names[0]}. Your contacts: ${names.join(', ')}.`.slice(0, 400),
  unknownContacts: (asked, names) => `PLACEHOLDER: I could not tell who "${asked.join('", "')}" is. Use a name from your contacts: ${names.join(', ')}.`.slice(0, 400),
  contactLine: (name, channel, hasPhone) => {
    const how = REASON_LINE[channel] || 'cannot be messaged on WhatsApp now';
    return channel === 'whatsapp' ? `${name}: ${how}` : `${name}: ${how}${hasPhone ? ', SMS if you do not arrive' : ''}`;
  },
  started: ({ place, deadline, lines }) => `PLACEHOLDER: Walk to ${place} started. Arrive by ${deadline}. ${lines.join('. ')}. Send ARRIVED when you get there.`.slice(0, 400),
  arrived: (place) => `PLACEHOLDER: Glad you arrived at ${place}. Your contacts are being told.`,
  arrivedLate: (place) => `PLACEHOLDER: Glad you are safe. Your contacts are being told you arrived at ${place}.`,
  tooLate: 'PLACEHOLDER: That walk ended more than 24 hours ago, so it cannot be marked as arrived. Start a new one with WALK.',
  noWalk: 'PLACEHOLDER: You have no walk running. Start one with WALK 20 to hostel tell Mum.',
  extended: (deadline) => `PLACEHOLDER: Extended. Arrive by ${deadline}.`,
  cancelled: (place) => `PLACEHOLDER: Walk to ${place} cancelled. Your contacts are being told.`,
  cannot: (message) => `PLACEHOLDER: ${message}`.slice(0, 400),
  status: ({ place, minutesLeft, deadline, lines }) => `PLACEHOLDER: Walk to ${place}: ${minutesLeft} min left (arrive by ${deadline}). ${lines.join('. ')}.`.slice(0, 400),
};

module.exports = {
  ACK,
  OPT_IN_TERMS,
  WORDING_VERSION,
  contactAlerts,
  contactReplies,
  contactReplyNotes,
  mediaResults,
  reports,
  voiceNotes,
  sosNotes,
  studentNotes,
  welfare,
  walk,
  inviteShareText,
  replies,
};
