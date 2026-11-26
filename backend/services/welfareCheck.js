/**
 * Welfare check, started by a contact on WhatsApp (Sprint 5):
 *   CHECK                 the one student who saved this WhatsApp as a contact
 *   CHECK ON <name>       one of several (first name, full name, or how the contact is saved)
 *   CHECK <n>             a number from the list we sent (stored for CHOICE_TTL_MS)
 *
 * Only someone whose WhatsApp is linked as one of that student's saved contacts, and who is opted in,
 * can start a check. Anyone else gets the same refusal and nothing reaches the student. The student
 * can switch checks off; the requester is then told, neutrally, that checks are not available.
 * Limits are in config/welfareCheck.js.
 */
const Contact = require('../models/Contact');
const User = require('../models/User');
const WelfareCheck = require('../models/WelfareCheck');
const WelfareChoice = require('../models/WelfareChoice');
const config = require('../config/welfareCheck');
const { welfare: wording } = require('./whatsappWording');

const HOUR_MS = 60 * 60 * 1000;
const minutes = () => Math.round(config.TIMEOUT_MS / 60000);

// Filled in by the step that asks the student: (check, user) => void. Never awaited by the reply.
let askStudentHook = null;
function onCheckStarted(fn) {
  askStudentHook = fn;
}

function parseCheck(text) {
  const clean = String(text || '').trim().replace(/[.!?]+$/, '').replace(/\s+/g, ' ');
  const match = clean.match(/^check(?:\s+on)?(?:\s+(.+))?$/i);
  if (!match) return null;
  const rest = (match[1] || '').trim();
  if (/^\d{1,2}$/.test(rest)) return { choice: Number(rest) };
  return { name: rest || null };
}

/** The students who saved this WhatsApp identity as a contact: [{ contact, user }]. */
async function studentsFor(identity) {
  const contacts = await Contact.find({ whatsAppIdentityId: identity._id }).lean();
  if (!contacts.length) return [];
  const users = await User.find({ _id: { $in: contacts.map((c) => c.userId) } })
    .select('firstName lastName notificationSettings phone').lean();
  const byId = new Map(users.map((u) => [String(u._id), u]));
  return contacts.filter((c) => byId.has(String(c.userId))).map((contact) => ({ contact, user: byId.get(String(contact.userId)) }));
}

const fullName = (user) => `${user.firstName || ''} ${user.lastName || ''}`.trim();
const label = ({ user }) => fullName(user) || user.firstName || 'SafeRoute user';

function matchName(candidates, name) {
  const wanted = name.toLowerCase();
  const by = (fn) => candidates.filter((c) => fn(c));
  let hits = by((c) => fullName(c.user).toLowerCase() === wanted);
  if (!hits.length) hits = by((c) => String(c.user.firstName || '').toLowerCase() === wanted);
  if (!hits.length) hits = by((c) => String(c.user.lastName || '').toLowerCase() === wanted);
  return hits;
}

/** Start a check on `user` for `contact`. Returns { body }. */
async function startCheck({ contact, user, identity, messageId, now = new Date() }) {
  const name = user.firstName || 'them';
  if (user.notificationSettings && user.notificationSettings.welfareChecks === false) {
    return { body: wording.notAvailable(name) };
  }

  const hourAgo = new Date(now.getTime() - HOUR_MS);
  const [fromThisContact, forStudent] = await Promise.all([
    WelfareCheck.countDocuments({ requesterContactId: contact._id, createdAt: { $gte: hourAgo } }),
    WelfareCheck.countDocuments({ userId: user._id, createdAt: { $gte: hourAgo } }),
  ]);
  if (fromThisContact >= config.LIMITS.perContactPerStudentPerHour) return { body: wording.tooManyFromYou(name) };
  if (forStudent >= config.LIMITS.perStudentPerHour) return { body: wording.tooManyForStudent(name) };

  let check;
  try {
    check = await WelfareCheck.create({
      userId: user._id,
      requesterContactId: contact._id,
      requesterName: contact.name,
      requesterIdentityId: identity._id,
      requestMessageId: messageId,
      expiresAt: new Date(now.getTime() + config.TIMEOUT_MS),
    });
  } catch (err) {
    if (!(err && err.code === 11000)) throw err;
    // A retried webhook for the same message: same answer, nothing new sent.
    if (await WelfareCheck.exists({ requestMessageId: messageId })) return { body: wording.started(name, minutes()) };
    // The unique index allows one pending check per student.
    return { body: wording.alreadyRunning(name) };
  }

  if (askStudentHook) {
    Promise.resolve()
      .then(() => askStudentHook(check.toObject(), user))
      .catch((e) => console.error('[welfare] asking the student failed:', e.message));
  }
  return { body: wording.started(name, minutes()), check };
}

/**
 * Handle CHECK from `identity`. Returns { body } — the reply — or null when `text` is not CHECK.
 */
async function handleCheckCommand({ identity, text, messageId, now = new Date() }) {
  const command = parseCheck(text);
  if (!command) return null;
  if (!identity || !identity.optIn || identity.optIn.status !== 'opted_in') return { body: wording.notAllowed };

  // A retried webhook for a check that already started gets the same answer.
  const existing = await WelfareCheck.findOne({ requestMessageId: messageId }).lean();
  if (existing) {
    const user = await User.findById(existing.userId).select('firstName').lean();
    return { body: wording.started((user && user.firstName) || 'them', minutes()) };
  }

  const candidates = await studentsFor(identity);
  if (!candidates.length) return { body: wording.notAllowed };

  let picked;
  if (command.choice !== null && command.choice !== undefined) {
    const list = await WelfareChoice.findOne({ identityId: identity._id, expiresAt: { $gt: now } }).lean();
    const option = list && list.options[command.choice - 1];
    if (!option) return { body: wording.choiceExpired };
    // Still one of this identity's students (a contact could have been removed since).
    picked = candidates.find((c) => String(c.contact._id) === String(option.contactId));
    if (!picked) return { body: wording.notAllowed };
  } else if (command.name) {
    const hits = matchName(candidates, command.name);
    if (hits.length === 1) [picked] = hits;
    else if (!hits.length) return { body: wording.unknownName(command.name, candidates.map(label)) };
    else return chooseFrom(identity, hits, now);
  } else if (candidates.length === 1) {
    [picked] = candidates;
  } else {
    return chooseFrom(identity, candidates, now);
  }

  return startCheck({ contact: picked.contact, user: picked.user, identity, messageId, now });
}

async function chooseFrom(identity, candidates, now) {
  const options = candidates.slice(0, 9).map((c) => ({ contactId: c.contact._id, userId: c.user._id, label: label(c) }));
  await WelfareChoice.findOneAndUpdate(
    { identityId: identity._id },
    { $set: { options, expiresAt: new Date(now.getTime() + config.CHOICE_TTL_MS) } },
    { upsert: true }
  );
  return { body: wording.choose(options.map((o) => o.label)) };
}

module.exports = {
  handleCheckCommand,
  onCheckStarted,
  parseCheck,
  startCheck,
  studentsFor,
};
