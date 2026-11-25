# Sprint 3 — Arrival watch

**Status.** "Done when" seen on the deployed Twilio Sandbox on 2026-11-26 with two phones: a watch started with `WALK` and from the web app, the contact heard started, arrived, cancelled, not arrived (WhatsApp and SMS) and arrived late (once), `STATUS` and `EXTEND` worked, and a contact sending `ARRIVED` changed nothing. Still open: Vanessa's wording and Ken's screen replace the placeholders, and the check-in templates are approved for a production sender. The code in the repository, covered by `npm test`: `WALK`, `ARRIVED`, `EXTEND`, `CANCEL` and `STATUS` on WhatsApp; one check-in lifecycle for the web and WhatsApp; WhatsApp messages to contacts for started, arrived, arrived late, cancelled and not arrived (once each, with provider status kept); and the web badge with placeholder wording. The sprint is finished when Vanessa's wording and Ken's screen replace the placeholders. Demo steps: [Using the Twilio Sandbox](../development.md#arrival-watch-demo-on-the-sandbox-sprint-3).

**How the build differs from the list below**, and why:

- **Late arrival.** `ARRIVED` (or the web Complete button) within 24 hours after expiry resolves the check-in as `arrived_late` and tells contacts "arrived safely (late)" once; the "not arrived" alert is never repeated. Older check-ins cannot be completed.
- **Channels.** The expiry alert goes to a WhatsApp contact on WhatsApp **and** by SMS (and email, as before), because it is the one message that must arrive; started, arrived, arrived late and cancelled are WhatsApp-only, and a contact who cannot be reached is reported to the student in chat. The reason for this deviation from the roadmap's "SMS as the fallback" is in [alerts](../alerts-and-realtime.md#arrival-watch-on-whatsapp).
- **`CANCEL`** was added. It ends the watch and tells contacts it was cancelled, so a watch is never abandoned silently.
- **Buttons are text commands.** Twilio's Sandbox cannot send custom Content templates, so there are no tap buttons there; a quick-reply button sends its title as text, so buttons on a production sender will use the same commands.
- **Sandbox precondition.** A contact is reached on WhatsApp only inside their 24-hour window (our templates cannot be sent from the Sandbox), so the demo has the contact message the Sandbox first.
- Web-started check-ins also tell WhatsApp contacts, so there is one behaviour wherever a check-in starts.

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
