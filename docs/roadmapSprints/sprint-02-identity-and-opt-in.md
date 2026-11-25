# Sprint 2 — Identity and opt-in

**Status.** "Done when" seen on the deployed Twilio Sandbox on 2026-11-25: a user connected WhatsApp with `LINK`, stopped and restarted messages from WhatsApp (`UNSUBSCRIBE`, `START`) and from the app, received nothing while opted out, and a contact linked, showed its WhatsApp name, was unlinked and could not reuse the code; the `LINK` rate limit refused the sixth wrong code. Still open: Vanessa's wording and Ken's screens replace the placeholders, and safety templates are approved for a production sender (the Sandbox cannot send them). The code in the repository: WhatsApp identities, `LINK` codes for users and contacts, `START`/`STOP`/`HELP` with a consent log, the outbound rules (opt-in and the 24-hour window) in the outbound service, the template catalogue, `notificationSettings.whatsapp`, and minimal screens with placeholder wording. It is covered by `npm test`. The sprint is finished when Vanessa's wording and Ken's screens replace the placeholders.

**How the build differs from the list below**, and why:

- A WhatsApp number is tied to a person by its **business-scoped user id (BSUID)**, not by `User.phone`. WhatsApp often does not share the phone number (users with a username arrive as `whatsapp:KE.…`), so linking is by a one-time code sent from WhatsApp (`LINK <code>`), and `User.phone` is filled in only when WhatsApp shares a number.
- Keywords: `LINK <code>`, `JOIN`/`START`, `STOP`/`UNSUBSCRIBE`/`OPT OUT`, `HELP`. On the Twilio Sandbox, `join` and `stop` are taken by Twilio, so `START` and `UNSUBSCRIBE` are what reach SafeRoute there.
- Templates are referenced by an approved Twilio Content SID or Meta template name and are refused until one is set. Twilio's Sandbox cannot send custom templates, so template delivery needs a production sender.
- Opt-in gates every non-command message, not only templates; an opted-out person receives only the STOP confirmation.

**Length.** About two weeks.

**Goal.** A phone number can be tied to a SafeRoute user, or known as an opted-in contact, and the system knows when it is allowed to message them.

## Build

- Link `User.phone` to a WhatsApp id after the user confirms a code in the app, or confirms a code sent to WhatsApp.
- Opt-in and opt-out keywords (`JOIN`, `STOP`) stored with the time and the wording they agreed to.
- Contacts are not messaged on WhatsApp until that number has opted in. SMS behaviour from today stays as it is.
- Template catalogue: missed check-in, SOS, arrival, welfare question. Templates are submitted to Meta before they are used. Free-form replies are allowed only inside the 24-hour window after the person last messaged SafeRoute.
- User setting `notificationSettings.whatsapp`, default off until they opt in.

## Done when

A user can connect a number, stop messages, and start them again. An outbound safety template is refused in code when the number has not opted in. The 24-hour rule is enforced in the outbound service, not left to the caller.

## Depends on

- [Sprint 1 — Channel foundation](sprint-01-channel-foundation.md)

## Unlocks

- [Sprint 3 — Arrival watch](sprint-03-arrival-watch.md)
- [Sprint 4 — Contact replies](sprint-04-contact-replies.md)
- [Sprint 6 — Incident intake from chat](sprint-06-incident-intake.md)
- [Sprint 8 — Campus alert subscriptions](sprint-08-alert-subscriptions.md)

## Related

- [Roadmap](../roadmap.md)
