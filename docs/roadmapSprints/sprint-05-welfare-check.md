# Sprint 5 — Welfare check

**Status.** In progress. The code is in the repository and covered by `npm test`: `CHECK` from a saved, opted-in contact; the question to the student in the app and on WhatsApp; `SAFE`, `NEED HELP` and `CALL ME` on WhatsApp and in the app; the timeout and escalation; late answers; contact replies on an escalated check; `CLOSE SOS`; the student's switch and history; and the admin list, with placeholder wording. The sprint is finished when the "Done when" section has been seen on the deployed sandbox and Vanessa's wording and Ken's screens replace the placeholders. Demo steps: [Welfare check demo](../development.md#welfare-check-demo-on-the-sandbox-sprint-5). How it works: [Welfare check](../alerts-and-realtime.md#welfare-check).

**How the build differs from the list below**, and why:

- **The student is asked in the app even when they are not opted in to WhatsApp.** The list says both numbers must be opted in. The requester must be (linked and opted in), but the student is always asked in the app and, on top, on WhatsApp when they are opted in. Otherwise a check on a student who has not joined WhatsApp, or whose 24-hour window has closed (the `welfare_question` template cannot be sent on the Sandbox), would ask nobody and only escalate. The requester is told the same thing either way and never learns the student's WhatsApp status.
- **`SAFE` no longer closes an SOS.** It answers welfare checks; with an SOS open the student is told "Your SOS is still open. Reply CLOSE SOS to end it." `CLOSE SOS` is the WhatsApp command that closes an SOS (the app's "I'm safe" button and the admin Close are unchanged). This changes Sprint 4, where `SAFE` closed it.
- **`NEED HELP` opens an SOS even with no check open, and even late**, through the same path as the app's SOS button, unless an SOS is already open. That duplicate protection is new (a short per-user lock); the app's SOS button itself is unchanged.
- **The timeout is 5 to 6 minutes**, because the watcher that checks it runs every 60 seconds.
- **No automatic SOS on silence.** No answer tells the requester, the other WhatsApp contacts and admins; only `NEED HELP` opens an SOS.
- **The student can switch checks off** ("Let my contacts check on me", on by default). The requester is then told, neutrally, that checks are not available.
- **Escalation is WhatsApp only** (no SMS or email), to the student's other contacts linked on WhatsApp.
- **Buttons are typed replies on the Sandbox**, which cannot send custom Content templates.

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
