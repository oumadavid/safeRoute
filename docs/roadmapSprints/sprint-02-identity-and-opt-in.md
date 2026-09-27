# Sprint 2 — Identity and opt-in

**Status.** Not started. This work is not in the repository.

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
