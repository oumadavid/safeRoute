# Sprint 3 — Arrival watch

**Status.** Not started. This work is not in the repository.

**Length.** About two weeks.

**Goal.** A student can tell someone, who has no SafeRoute account, that they are walking somewhere, and that person hears either "I arrived" or "they have not arrived."

```mermaid
sequenceDiagram
  participant Student
  participant Bot as SafeRoute on WhatsApp
  participant API
  participant Contact

  Student->>Bot: Walking to hostel, tell Mum, 20 min
  Bot->>API: Start arrival watch and check-in
  API->>Contact: Template: they started walking
  Student->>Bot: I arrived
  Bot->>API: Complete the watch
  API->>Contact: Template: they arrived
  alt No arrival before the deadline
    API->>Contact: Template: they have not arrived
  end
```

## Build

- Parse a small command set. Also offer buttons so the student is not typing under stress.
- Reuse check-in duration limits (5–240 minutes) and the existing expiry watcher, extended so a completed arrival notifies the contact on WhatsApp.
- The contact's phone must already be opted in ([Sprint 2](sprint-02-identity-and-opt-in.md)). If it is not, the student sees that in the chat and the current SMS path can still run.
- One active arrival watch per student, matching today's single active check-in.

## Done when

The sequence above works against the sandbox for an opted-in contact, and the same check-in is visible in the web app.

## Depends on

- [Sprint 2 — Identity and opt-in](sprint-02-identity-and-opt-in.md)

## Unlocks

- [Sprint 5 — Welfare check](sprint-05-welfare-check.md)
- [Sprint 7 — Escorts](sprint-07-escorts.md) uses this completion path

## Related

- [Roadmap](../roadmap.md)
