# Sprint 5 — Welfare check

**Status.** Not started. This work is not in the repository.

**Length.** About two weeks.

**Goal.** Someone other than the student can start a safety check. Today only the student can.

```mermaid
sequenceDiagram
  participant Contact
  participant Bot as SafeRoute on WhatsApp
  participant Student
  participant Others as Other opted-in contacts

  Contact->>Bot: Check on Amina
  Bot->>Student: Are you safe? Safe / Need help / Call me
  alt Student taps Safe
    Student->>Bot: Safe
    Bot->>Contact: They say they are safe
  else No reply before the timeout
    Bot->>Contact: No reply
    Bot->>Others: Escalation template
  else Student taps Need help
    Student->>Bot: Need help
    Bot->>Contact: They need help
    Note over Bot: Existing SOS path runs
  end
```

## Build

- The contact must be on that student's contact list, and both numbers must be opted in. A stranger who knows a first name cannot start a check.
- Timeout is short and explicit (propose 5 minutes, configurable per user later).
- `Need help` opens the existing SOS flow, including live share when a location is available.
- Rate-limit welfare checks so one contact cannot spam a student.

## Done when

The three branches in the diagram are covered, including the case where the student never answers. A number that is not a saved contact gets a refusal and nothing is sent to the student.

## Depends on

- [Sprint 3 — Arrival watch](sprint-03-arrival-watch.md)
- [Sprint 4 — Contact replies](sprint-04-contact-replies.md)

## Related

- [Roadmap](../roadmap.md)
