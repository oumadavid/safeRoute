# Sprint 4 — Contact replies

**Status.** Not started. This work is not in the repository.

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
