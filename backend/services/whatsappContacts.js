/**
 * Saved contacts on WhatsApp: invite (a 7-day LINK code the student forwards), status for the
 * contact list, unlink, and contactChannels — which channels a contact can be reached on.
 * Sprint 2 sends nothing to contacts on WhatsApp; SMS and email behave exactly as before.
 */
const Contact = require('../models/Contact');
const WhatsAppIdentity = require('../models/WhatsAppIdentity');
const WhatsAppLinkCode = require('../models/WhatsAppLinkCode');
const { issueCode, revokeContactCodes } = require('./whatsappLinking');
const { linkInstructions } = require('./whatsappAccount');
const { inviteShareText } = require('./whatsappWording');

async function inviteContact({ userId, studentFirstName, contactId }) {
  const contact = await Contact.findOne({ _id: contactId, userId: String(userId) }).lean();
  if (!contact) return null;
  const { code, expiresAt } = await issueCode({ purpose: 'contact', userId, contactId: contact._id });
  const instructions = linkInstructions(code, expiresAt);
  return {
    ...instructions,
    shareText: inviteShareText({ studentFirstName, ...instructions }),
  };
}

/** Drop the WhatsApp link (and any open invite) for one of the user's contacts. */
async function unlinkContact({ userId, contactId }) {
  const contact = await Contact.findOneAndUpdate(
    { _id: contactId, userId: String(userId) },
    { $unset: { whatsAppIdentityId: 1, whatsAppLinkedAt: 1 } },
    { new: true }
  ).lean();
  if (!contact) return null;
  await revokeContactCodes(contact._id);
  return contact;
}

/**
 * The `whatsapp` block for each contact in the list:
 * `{ status: not_invited | invited | linked | opted_out, displayName, linkedAt, inviteExpiresAt }`.
 * displayName is the contact's own WhatsApp profile name, so the student can see who linked.
 */
async function withWhatsAppStatus(contacts) {
  const identityIds = contacts.map((c) => c.whatsAppIdentityId).filter(Boolean);
  const contactIds = contacts.map((c) => c._id);
  const [identities, invites] = await Promise.all([
    WhatsAppIdentity.find({ _id: { $in: identityIds } }).select('profileName optIn').lean(),
    WhatsAppLinkCode.find({ contactId: { $in: contactIds }, purpose: 'contact', state: 'open', expiresAt: { $gt: new Date() } })
      .select('contactId expiresAt').lean(),
  ]);
  const identityById = new Map(identities.map((i) => [String(i._id), i]));
  const inviteByContact = new Map(invites.map((i) => [String(i.contactId), i]));

  return contacts.map((contact) => {
    const plain = typeof contact.toObject === 'function' ? contact.toObject() : contact;
    const identity = plain.whatsAppIdentityId && identityById.get(String(plain.whatsAppIdentityId));
    const invite = inviteByContact.get(String(plain._id));
    let status = 'not_invited';
    if (identity) status = identity.optIn && identity.optIn.status === 'opted_out' ? 'opted_out' : 'linked';
    else if (invite) status = 'invited';
    return {
      ...plain,
      whatsapp: {
        status,
        displayName: identity ? identity.profileName || null : null,
        linkedAt: identity ? plain.whatsAppLinkedAt || null : null,
        inviteExpiresAt: !identity && invite ? invite.expiresAt : null,
      },
    };
  });
}

/**
 * Which channels can reach this contact. WhatsApp only when linked and opted in; SMS and email
 * are unchanged and remain the fallback. For Sprint 3 onward.
 */
async function contactChannels(contact) {
  let whatsapp = false;
  if (contact && contact.whatsAppIdentityId) {
    const identity = await WhatsAppIdentity.findById(contact.whatsAppIdentityId).select('optIn').lean();
    whatsapp = Boolean(identity && identity.optIn && identity.optIn.status === 'opted_in');
  }
  return {
    whatsapp,
    sms: Boolean(contact && contact.phone),
    email: Boolean(contact && contact.email),
  };
}

module.exports = {
  contactChannels,
  inviteContact,
  unlinkContact,
  withWhatsAppStatus,
};
