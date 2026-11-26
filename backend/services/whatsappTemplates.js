/**
 * Safety template catalogue. A business-initiated WhatsApp message outside the 24-hour window must
 * be an approved template. The wording below is a PLACEHOLDER summary for the message log only:
 * the text that ships is Vanessa's, submitted for approval (through Twilio's Content templates, or
 * Meta directly), and referenced here by id. Until an id is configured, sends are refused.
 *
 * Twilio: TWILIO_CONTENT_SID_<KEY> = the approved Content SID (HX…). Variables go in ContentVariables.
 * Meta:   META_TEMPLATE_<KEY> = the approved template name; META_TEMPLATE_LANGUAGE (default `en`).
 *
 * The Twilio Sandbox only allows its own pre-approved templates, so none of these can be delivered there.
 */
const TEMPLATES = {
  missed_checkin: {
    variables: ['studentName', 'place'],
    summary: 'PLACEHOLDER template missed_checkin: {{studentName}} missed a safety check-in near {{place}}.',
  },
  sos: {
    variables: ['studentName', 'mapLink'],
    summary: 'PLACEHOLDER template sos: {{studentName}} needs help. {{mapLink}}',
  },
  arrival: {
    variables: ['studentName', 'place'],
    summary: 'PLACEHOLDER template arrival: {{studentName}} arrived at {{place}}.',
  },
  walk_started: {
    variables: ['studentName', 'place', 'deadline'],
    summary: 'PLACEHOLDER template walk_started: {{studentName}} started walking to {{place}} and expects to arrive by {{deadline}}.',
  },
  arrived_late: {
    variables: ['studentName', 'place'],
    summary: 'PLACEHOLDER template arrived_late: {{studentName}} has now arrived safely at {{place}}, after their check-in time.',
  },
  walk_cancelled: {
    variables: ['studentName', 'place'],
    summary: 'PLACEHOLDER template walk_cancelled: {{studentName}} cancelled their walk to {{place}}.',
  },
  contact_reached: {
    variables: ['responderName', 'studentName'],
    summary: 'PLACEHOLDER template contact_reached: {{responderName}} says they have reached {{studentName}}.',
  },
  sos_safe: {
    variables: ['studentName'],
    summary: 'PLACEHOLDER template sos_safe: {{studentName}} says they are safe. Their SOS is closed.',
  },
  welfare_question: {
    variables: ['contactName'],
    summary: 'PLACEHOLDER template welfare_question: {{contactName}} asked whether you are safe.',
  },
  welfare_answer: {
    variables: ['answerText'],
    summary: 'PLACEHOLDER template welfare_answer: {{answerText}}',
  },
  welfare_no_reply: {
    variables: ['studentName', 'minutes'],
    summary: 'PLACEHOLDER template welfare_no_reply: no reply from {{studentName}} within {{minutes}} minutes.',
  },
  welfare_escalation: {
    variables: ['requesterName', 'studentName', 'minutes'],
    summary: 'PLACEHOLDER template welfare_escalation: {{requesterName}} checked on {{studentName}}; no reply within {{minutes}} minutes.',
  },
};

function envKey(prefix, key) {
  return `${prefix}${String(key).toUpperCase()}`;
}

/** The approved provider template for `key`, or null when it is unknown or not configured. */
function templateConfig(key, provider) {
  if (!Object.prototype.hasOwnProperty.call(TEMPLATES, key)) return null;
  if (provider === 'twilio') {
    const contentSid = process.env[envKey('TWILIO_CONTENT_SID_', key)];
    return contentSid ? { contentSid } : null;
  }
  if (provider === 'meta') {
    const name = process.env[envKey('META_TEMPLATE_', key)];
    return name ? { name, language: process.env.META_TEMPLATE_LANGUAGE || 'en' } : null;
  }
  return null;
}

/** Ordered variable values for a template; missing values become empty strings. */
function templateValues(key, variables = {}) {
  const def = TEMPLATES[key];
  return def ? def.variables.map((name) => String(variables[name] == null ? '' : variables[name])) : [];
}

/** Log line for the message row (never sent): the placeholder summary with values filled in. */
function templateSummary(key, variables = {}) {
  const def = TEMPLATES[key];
  if (!def) return `[template ${key}]`;
  return def.summary.replace(/\{\{(\w+)\}\}/g, (_, name) => String(variables[name] == null ? '' : variables[name])).slice(0, 400);
}

module.exports = {
  TEMPLATES,
  templateConfig,
  templateSummary,
  templateValues,
};
