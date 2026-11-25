/**
 * Arrival-watch commands on WhatsApp, for a student whose WhatsApp is linked to their account:
 *   WALK <minutes> to <place> tell <contact>[, <contact>]   (also: "Walking to hostel, tell Mum, 20 min")
 *   ARRIVED      complete the watch (or, within 24 hours of expiry, report a late arrival)
 *   EXTEND <min> add 5–60 minutes
 *   CANCEL       end the watch; contacts are told it was cancelled
 *   STATUS       time left and how each contact is being told
 * They act only on check-ins owned by the user this WhatsApp is linked to. A contact's WhatsApp is not
 * linked to the student, so a contact sending ARRIVED changes nothing.
 */
const Contact = require('../models/Contact');
const CheckinNotification = require('../models/CheckinNotification');
const lifecycle = require('./checkinLifecycle');
const notifier = require('./checkinNotifier');
const { walk } = require('./whatsappWording');

const UNIT = '(hours?|hrs?|h|minutes?|mins?|m)';

/** Minutes from "20", "20 min", "1h", "1.5 hours". */
function toMinutes(amount, unit) {
  const n = Number(amount);
  if (!Number.isFinite(n)) return NaN;
  return /^h/i.test(unit || '') ? Math.round(n * 60) : Math.round(n);
}

/** Parse the text after WALK/WALKING. Returns { minutes, place, names } (any may be missing). */
function parseWalk(rest) {
  let text = ` ${String(rest || '')} `;
  let minutes;
  const withUnit = text.match(new RegExp(`(\\d{1,3}(?:\\.\\d+)?)\\s*${UNIT}(?=[\\s,.]|$)`, 'i'));
  if (withUnit) {
    minutes = toMinutes(withUnit[1], withUnit[2]);
    text = text.replace(withUnit[0], ' ');
  } else {
    const bare = text.match(/(^|[\s,])(\d{1,3})(?=\s*(,|$|\s+(to|tell)\b))/i);
    if (bare) {
      minutes = toMinutes(bare[2]);
      text = text.replace(bare[0], `${bare[1]}`);
    }
  }
  const tell = text.match(/\btell\s+(.+?)(?=\s+to\s|$)/i);
  const names = tell
    ? tell[1].split(/,|\band\b|&/i).map((s) => s.replace(/[.!]+$/, '').trim()).filter(Boolean)
    : [];
  if (tell) text = text.replace(tell[0], ' ');
  const to = text.match(/\bto\s+(.+?)(?=\s+tell\b|,|$)/i);
  const place = to ? to[1].replace(/[.!,]+$/, '').trim().slice(0, 80) : undefined;
  return { minutes, place: place || undefined, names };
}

function parseWalkCommand(text) {
  const clean = String(text || '').trim().replace(/\s+/g, ' ');
  const upper = clean.toUpperCase().replace(/[.!]+$/, '');
  const walkMatch = clean.match(/^(walk|walking)\b(.*)$/i);
  if (walkMatch) return { type: 'walk', ...parseWalk(walkMatch[2]) };
  if (/^(I )?ARRIVED( SAFELY)?$/.test(upper)) return { type: 'arrived' };
  const extend = upper.match(/^EXTEND(?: (\d{1,3})(?: ?(?:M|MIN|MINS|MINUTES))?)?$/);
  if (extend) return { type: 'extend', minutes: extend[1] ? Number(extend[1]) : 15 };
  if (/^CANCEL( WALK)?$/.test(upper)) return { type: 'cancel' };
  if (upper === 'STATUS') return { type: 'status' };
  return null;
}

const SYNONYMS = {
  mum: ['mum', 'mom', 'mother', 'mama', 'ma', 'parent'],
  dad: ['dad', 'father', 'papa', 'baba', 'parent'],
};
function relationshipWords(name) {
  const key = name.toLowerCase();
  for (const words of Object.values(SYNONYMS)) if (words.includes(key)) return words;
  return [key];
}

/**
 * Match the names a student typed to their saved contacts, by name or relationship.
 * Returns { contacts, unknown, ambiguous }.
 */
async function matchContacts(userId, names) {
  const all = await Contact.find({ userId: String(userId) }).lean();
  const contacts = [];
  const unknown = [];
  const ambiguous = [];
  for (const name of names) {
    const wanted = name.toLowerCase();
    let hits = all.filter((c) => c.name.toLowerCase() === wanted);
    if (!hits.length) hits = all.filter((c) => c.name.toLowerCase().split(/\s+/).includes(wanted));
    if (!hits.length) {
      const words = relationshipWords(name);
      hits = all.filter((c) => c.relationship && words.includes(c.relationship.toLowerCase()))
        .concat(all.filter((c) => words.includes(c.name.toLowerCase())));
      hits = hits.filter((c, i) => hits.findIndex((x) => String(x._id) === String(c._id)) === i);
    }
    if (hits.length === 1) {
      if (!contacts.some((c) => String(c._id) === String(hits[0]._id))) contacts.push(hits[0]);
    } else if (hits.length === 0) unknown.push(name);
    else ambiguous.push(name);
  }
  return { contacts, unknown, ambiguous, all };
}

/** One short line per contact: how they will hear. */
async function deliveryLines(contacts, checkin) {
  const lines = [];
  for (const contact of contacts) {
    let channel;
    if (checkin) {
      const note = await CheckinNotification.findOne({ checkinId: checkin._id, contactId: contact._id, event: 'started' }).lean();
      channel = note && ['sent', 'delivered', 'read'].includes(note.status) ? 'whatsapp' : (note ? note.reason || note.status : 'pending');
    } else {
      const prediction = await notifier.predict(contact, 'started');
      channel = prediction.ok ? 'whatsapp' : prediction.reason;
    }
    lines.push(walk.contactLine(contact.name, channel, Boolean(contact.phone)));
  }
  return lines;
}

function minutesLeft(checkin) {
  return Math.max(0, Math.round((new Date(checkin.endTime).getTime() - Date.now()) / 60000));
}

/**
 * Handle a walk command for `identity`. Returns { body } — the reply — or null if `text` is not a
 * walk command. Never throws for a user mistake; the reply explains it.
 */
async function handleWalkCommand({ identity, text, messageId }) {
  const command = parseWalkCommand(text);
  if (!command) return null;
  if (!identity || !identity.userId) return { body: walk.notLinked };
  // An opted-out person gets no reply anyway; make sure nothing changes on their behalf either.
  if (identity.optIn && identity.optIn.status === 'opted_out') return { body: walk.notLinked };
  const userId = identity.userId;

  try {
    if (command.type === 'walk') {
      if (!Number.isFinite(command.minutes)) return { body: walk.usage };
      if (command.minutes < lifecycle.MIN_MINUTES || command.minutes > lifecycle.MAX_MINUTES) return { body: walk.badDuration };
      const match = await matchContacts(userId, command.names);
      if (!match.all.length) return { body: walk.noContacts };
      if (!command.names.length) return { body: walk.whoToTell(match.all.map((c) => c.name)) };
      if (match.unknown.length || match.ambiguous.length) {
        return { body: walk.unknownContacts([...match.unknown, ...match.ambiguous], match.all.map((c) => c.name)) };
      }
      const lines = await deliveryLines(match.contacts);
      const checkin = await lifecycle.startCheckin({
        userId,
        contactIds: match.contacts.map((c) => c._id),
        durationMinutes: command.minutes,
        destination: command.place,
        source: 'whatsapp',
        sourceMessageId: messageId,
        reportRefusals: false, // the reply below already says who will be reached
      });
      return { body: walk.started({ place: lifecycle.placeOf(checkin), deadline: lifecycle.deadlineLabel(checkin.endTime), lines }) };
    }

    if (command.type === 'arrived') {
      const { checkin, outcome } = await lifecycle.completeCheckin({ userId });
      return { body: outcome === 'arrived_late' ? walk.arrivedLate(lifecycle.placeOf(checkin)) : walk.arrived(lifecycle.placeOf(checkin)) };
    }

    if (command.type === 'extend') {
      const checkin = await lifecycle.extendCheckin({ userId, minutes: command.minutes });
      return { body: walk.extended(lifecycle.deadlineLabel(checkin.endTime)) };
    }

    if (command.type === 'cancel') {
      const checkin = await lifecycle.cancelCheckin({ userId });
      return { body: walk.cancelled(lifecycle.placeOf(checkin)) };
    }

    // STATUS
    const checkin = await lifecycle.currentFor(userId);
    if (!checkin) return { body: walk.noWalk };
    const contacts = await Contact.find({ _id: { $in: checkin.contactsNotified } }).lean();
    const lines = await deliveryLines(contacts, checkin);
    return { body: walk.status({ place: lifecycle.placeOf(checkin), minutesLeft: minutesLeft(checkin), deadline: lifecycle.deadlineLabel(checkin.endTime), lines }) };
  } catch (err) {
    if (err instanceof lifecycle.CheckinError) {
      if (err.code === 'not_found') return { body: walk.noWalk };
      if (err.code === 'too_old') return { body: walk.tooLate };
      return { body: walk.cannot(err.message) };
    }
    throw err;
  }
}

module.exports = {
  handleWalkCommand,
  matchContacts,
  parseWalk,
  parseWalkCommand,
};
