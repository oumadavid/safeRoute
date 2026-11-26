# Sprint 4 — Contact replies

**Status.** In progress. The code is in the repository and covered by `npm test`: SOS on WhatsApp, `ON MY WAY` / `REACHED` / `SECURITY` replies to an alert the contact received, the effects on the check-in or SOS, the student's and admins' notifications, `SAFE` and the "I'm safe" button, the admin "SOS & alerts" tab, and the reply in Safe Check-in history, with placeholder wording. The sprint is finished when the "Done when" section has been seen on the deployed sandbox and Vanessa's wording and Ken's screens replace the placeholders. Demo steps: [Contact replies demo](../development.md#contact-replies-demo-on-the-sandbox-sprint-4).

**How the build differs from the list below**, and why:

- **SOS on WhatsApp was added.** The SOS only went out by SMS and email, so contacts had nothing on WhatsApp to answer. It now goes on WhatsApp as well (SMS and email unchanged and never waiting on WhatsApp).
- **REACHED on an SOS does not close it.** It records "contact reached" for the student and admins; the SOS stays open until the student confirms they are safe (`SAFE` or the "I'm safe" button) or an admin closes it. On a missed check-in, REACHED marks it handled. Later escalations must check *resolved*, not *handled*.
- **"Stops further expiry nags"**: there were no repeated expiry messages to stop. Handled is recorded so later sprints can respect it, through `isResolved`.
- **The admin views were built.** There was no admin SOS or missed check-in view; the "SOS & alerts" tab and `GET /api/admin/emergencies` show the latest reply.
- **Buttons are typed replies on the Sandbox**, which cannot send custom Content templates. Buttons on a production sender send the same text.
- **Call security** sends `CAMPUS_SECURITY_PHONE`, or 999 and 112 when it is not set.
- **The other contacts** hear "<name> says they have reached <student>" after a REACHED; never that the student is safe.

**Length.** About two weeks.

**Goal.** A message to a contact is not the end of the story. Their answer updates the check-in or the SOS.

## Build

- Reply buttons on missed-check-in and SOS templates: `On my way`, `I reached them`, `Call security`.
- Persist the reply on the check-in or `EmergencyIncident` (the schema already has `respondedBy` and does not use it).
- Tell the student in the app inbox and, if they are inside the 24-hour window, on WhatsApp.
- `I reached them` marks the alert handled and stops further expiry nags for that event.
- The admin incident and SOS views show the latest reply.

## Done when

A contact can close the loop from WhatsApp, and the student and an admin both see that status without reading the provider's dashboard.

## Depends on

- [Sprint 2 — Identity and opt-in](sprint-02-identity-and-opt-in.md)

It is more useful after [Sprint 3 — Arrival watch](sprint-03-arrival-watch.md). [Sprint 5 — Welfare check](sprint-05-welfare-check.md) needs it.

## Unlocks

- [Sprint 5 — Welfare check](sprint-05-welfare-check.md)
- [Sprint 7 — Escorts](sprint-07-escorts.md)

## Related

- [Roadmap](../roadmap.md)
