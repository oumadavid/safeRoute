# Sprint 7 — Escorts

**Status.** Not started. This work is not in the repository.

**Length.** About two weeks.

**Goal.** A student can ask for someone to walk with them, and a specific person can accept, without a new map product.

## Build

- Command or button: need a walk from A to B.
- Fan-out to campus security numbers and, later, a volunteer list. Both must be opted in.
- First acceptance wins. Everyone else is told the request is taken.
- The walk uses a live-share session of kind `walk` and posts the public link into the thread.
- Arrival uses the [Sprint 3](sprint-03-arrival-watch.md) completion path.
- If nobody accepts within a set time, the student is told and offered a normal check-in instead.

## Done when

One acceptance assigns one escort, the live link updates, and completion notifies both sides. A second acceptance does not create a second escort.

## Depends on

- [Sprint 3 — Arrival watch](sprint-03-arrival-watch.md)
- [Sprint 4 — Contact replies](sprint-04-contact-replies.md)
- [Sprint 6 — Incident intake from chat](sprint-06-incident-intake.md)

Security has to see the request in WhatsApp, and the admin UI should still show the assignment.

## Related

- [Roadmap](../roadmap.md)
