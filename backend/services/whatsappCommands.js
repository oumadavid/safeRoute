/**
 * The WhatsApp command set:
 *   LINK <code>                    connect to a SafeRoute account or a student's contact list, and opt in
 *   JOIN | START                   opt in
 *   STOP | UNSUBSCRIBE | OPT OUT   opt out
 *   HELP                           list the commands
 *   CLOSE SOS                      the student closes their open SOS
 *   SAFE | NEED HELP | CALL ME     the student answers a welfare check (SAFE never closes an SOS)
 *   SOS                            the student opens an SOS (same as NEED HELP)
 *   REPORT <text>, then photos, voice notes, a location pin; CANCEL REPORT   the student reports an incident
 *   CHECK [ON <name>] | CHECK <n>  a contact starts a welfare check
 *   ON MY WAY | REACHED | SECURITY a contact answers an alert they received
 *   WALK, ARRIVED, EXTEND, CANCEL, STATUS   the student's arrival watch
 * Anything else is answered with the acknowledgement and a pointer to HELP.
 *
 * On the Twilio Sandbox, `join <word>` and `stop` are handled by Twilio itself and never reach us,
 * so use LINK, START and UNSUBSCRIBE there.
 */
const { optIn, optOut } = require('./whatsappConsent');
const { consumeCode } = require('./whatsappLinking');
const { replies } = require('./whatsappWording');
const { handleWalkCommand } = require('./walkCommands');
const { handleReplyCommand } = require('./contactReplies');
require('./contactReplyEffects'); // registers what a contact reply does
const { handleCloseSosCommand } = require('./sosService');
const { handleCheckCommand } = require('./welfareCheck');
const { handleStudentAnswer } = require('./welfareStudent'); // also registers how the student is asked
const { handleReportMessage } = require('./incidentReports');
require('./incidentReportMedia'); // registers how report photos and voice notes are handled
require('./incidentVoiceNotes'); // registers voice-note checks and transcription

function parseCommand(text) {
  const clean = String(text || '').trim().replace(/[.!]+$/, '').replace(/\s+/g, ' ');
  const upper = clean.toUpperCase();
  const link = upper.match(/^LINK(?: (.*))?$/);
  if (link) return { type: 'link', code: link[1] || '' };
  if (upper === 'JOIN' || upper === 'START') return { type: 'opt_in' };
  if (upper === 'STOP' || upper === 'UNSUBSCRIBE' || upper === 'OPT OUT' || upper === 'OPTOUT') return { type: 'opt_out' };
  if (upper === 'HELP') return { type: 'help' };
  return { type: 'other' };
}

/**
 * Apply the command in `message` for `identity` and choose the reply.
 * Safe to run again for the same message (retried webhook): every effect is keyed on message.id.
 * Returns `{ identity, body, kind }` where kind is `command_reply` or `stop_confirmation`.
 */
async function handleCommand({ message, identity }) {
  const command = parseCommand(message.text);
  const at = new Date();

  if (command.type === 'opt_out') {
    const { identity: next } = await optOut(identity._id, { source: 'whatsapp', messageId: message.id, at });
    return { identity: next, body: replies.optedOut, kind: 'stop_confirmation' };
  }

  if (command.type === 'opt_in') {
    const { identity: next, changed } = await optIn(identity._id, { source: 'whatsapp', messageId: message.id, at });
    return { identity: next, body: changed ? replies.optedIn : replies.alreadyOptedIn, kind: 'command_reply' };
  }

  if (command.type === 'link') {
    const result = await consumeCode({ identity, code: command.code, messageId: message.id, from: message.from, now: at });
    if (!result.ok) return { identity, body: replies.linkRefused, kind: 'command_reply' };
    const body = result.purpose === 'contact'
      ? replies.linkedContact(result.user.firstName)
      : replies.linkedUser(result.user.firstName);
    return { identity: result.identity, body, kind: 'command_reply' };
  }

  // The student closing their own SOS: CLOSE SOS (SAFE does not close it).
  const close = await handleCloseSosCommand({ identity, text: message.text });
  if (close) return { identity, body: close.body, kind: 'command_reply' };

  // The student answering a welfare check: SAFE, NEED HELP, CALL ME.
  const answer = await handleStudentAnswer({ identity, text: message.text });
  if (answer) return { identity, body: answer.body, kind: 'command_reply' };

  // An incident report: REPORT, CANCEL REPORT, and photos, voice notes or a pin for the open report.
  // A null body means the reply is sent later (media is checked in the background).
  const report = await handleReportMessage({ identity, message });
  if (report) return { identity, body: report.body, kind: 'command_reply' };

  // A contact asking SafeRoute to check on a student: CHECK, CHECK ON <name>, CHECK <n>.
  const check = await handleCheckCommand({ identity, text: message.text, messageId: message.id });
  if (check) return { identity, body: check.body, kind: 'command_reply' };

  // A contact answering an alert they received: ON MY WAY, REACHED, SECURITY.
  const reply = await handleReplyCommand({ identity, text: message.text, messageId: message.id });
  if (reply) return { identity, body: reply.body, kind: 'command_reply' };

  // Arrival watch: WALK, ARRIVED, EXTEND, CANCEL, STATUS (only for a WhatsApp linked to the student).
  const walkReply = await handleWalkCommand({ identity, text: message.text, messageId: message.id });
  if (walkReply) return { identity, body: walkReply.body, kind: 'command_reply' };

  if (command.type === 'help') return { identity, body: replies.help, kind: 'command_reply' };
  return { identity, body: replies.unknown, kind: 'command_reply' };
}

module.exports = {
  handleCommand,
  parseCommand,
};
