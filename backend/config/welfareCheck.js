/**
 * Welfare check settings, in one place (Sprint 5). Change the numbers here; nothing else hard-codes them.
 *
 * The timeout is checked by the existing watcher, which runs every 60 seconds, so a 5-minute check
 * escalates between 5 and 6 minutes after it starts.
 */
const MINUTE = 60 * 1000;

module.exports = {
  // How long the student has to answer before the other contacts are told.
  TIMEOUT_MS: 5 * MINUTE,
  // An answer after the timeout is still accepted (and passed on as a late answer) for this long.
  LATE_ANSWER_MS: 24 * 60 * MINUTE,
  // A numbered "CHECK 2" list is valid for this long.
  CHOICE_TTL_MS: 10 * MINUTE,
  // A location this recent can start live share when the student answers NEED HELP on WhatsApp.
  FRESH_LOCATION_MS: 10 * MINUTE,

  LIMITS: {
    // At most one check waiting for the student at a time (also enforced by a unique index).
    openPerStudent: 1,
    // Checks one contact can start on one student per rolling hour.
    perContactPerStudentPerHour: 3,
    // Checks all of a student's contacts together can start per rolling hour.
    perStudentPerHour: 6,
  },
};
