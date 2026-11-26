const mongoose = require('mongoose');

/**
 * A welfare check (Sprint 5): a saved, opted-in contact asked SafeRoute to check on a student.
 *
 * Status moves only forward, each step one atomic update, so an answer and the timeout cannot both win:
 *   pending → answered        the student answered in time
 *   pending → escalated       no answer in time: the requester, other contacts and admins were told
 *   escalated → answered_late the student answered after the timeout (within LATE_ANSWER_MS)
 * At most one check per student is pending (partial unique index).
 */
const welfareCheckSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true }, // the student
  requesterContactId: { type: mongoose.Schema.Types.ObjectId, ref: 'Contact', required: true },
  requesterName: { type: String, maxlength: 100 },
  requesterIdentityId: { type: mongoose.Schema.Types.ObjectId, ref: 'WhatsAppIdentity' },
  // The WhatsApp message that asked for the check: a retried webhook cannot start a second one.
  requestMessageId: { type: String, required: true, maxlength: 140 },

  status: { type: String, enum: ['pending', 'answered', 'escalated', 'answered_late'], default: 'pending' },
  expiresAt: { type: Date, required: true },

  answer: { type: String, enum: ['safe', 'need_help', 'call_me'] },
  answeredAt: Date,
  answeredVia: { type: String, enum: ['whatsapp', 'app'] },
  // The SOS opened (or already open) when the student answered NEED HELP.
  sosIncidentId: { type: mongoose.Schema.Types.ObjectId, ref: 'EmergencyIncident' },

  // How the student was asked on WhatsApp (they are always asked in the app). Never told to the requester.
  question: {
    status: { type: String, enum: ['pending', 'sent', 'refused', 'failed'] },
    reason: { type: String, maxlength: 300 },
  },

  escalatedAt: Date,
  // The other contacts told about the missing answer (the requester is told separately).
  escalatedContactIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Contact' }],

  // Contacts' ON MY WAY / REACHED / SECURITY after an escalation. A REACHED never answers the check:
  // only the student can.
  respondedBy: [{
    _id: false,
    contactId: { type: mongoose.Schema.Types.ObjectId, ref: 'Contact' },
    contactName: String,
    response: { type: String, enum: ['on_my_way', 'reached', 'call_security'] },
    respondedAt: Date,
  }],
  contactReachedAt: Date,
  contactReachedByContactId: { type: mongoose.Schema.Types.ObjectId, ref: 'Contact' },
  contactReachedByName: String,
}, { timestamps: true });

welfareCheckSchema.index({ requestMessageId: 1 }, { unique: true });
welfareCheckSchema.index({ userId: 1 }, { unique: true, partialFilterExpression: { status: 'pending' }, name: 'one_pending_per_student' });
welfareCheckSchema.index({ status: 1, expiresAt: 1 });
welfareCheckSchema.index({ userId: 1, createdAt: -1 });
welfareCheckSchema.index({ requesterContactId: 1, createdAt: -1 });

module.exports = mongoose.model('WelfareCheck', welfareCheckSchema);
