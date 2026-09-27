# Roadmap

This is the plan for work that is **not in the repository**. The documents beside this file describe what already runs. Do not treat a sprint below as a feature that can be demoed until its code is merged.

Sprints are ordered by dependency. A sprint is about two weeks for a small team. Dates are not assigned. A later sprint can start only when the sprints it lists are done.

WhatsApp is a long-term channel, not a hackathon-only demo. The web app remains the place for the map, route drawing, and the admin dashboard.

## Why this order

People who never install SafeRoute are the point of the channel. The first sprints make that channel safe to operate. The next sprints add the conversations that the app cannot have today: a contact who replies, a student who says they arrived, and a parent who asks "are you safe?" without an account. Incident intake, escorts, and broadcasts come after that loop works, because they reuse the same identity, templates, and message log.

```mermaid
flowchart TD
  s1[Sprint 1 Channel foundation]
  s2[Sprint 2 Identity and opt-in]
  s3[Sprint 3 Arrival watch]
  s4[Sprint 4 Contact replies]
  s5[Sprint 5 Welfare check]
  s6[Sprint 6 Chat incident intake]
  s7[Sprint 7 Escorts]
  s8[Sprint 8 Alert subscriptions]
  s9[Sprint 9 Voice SOS in the app]
  s10[Sprint 10 Premium payments]
  s11[Sprint 11 Quality baseline]
  s12[Sprint 12 Native shell]

  s1 --> s2
  s2 --> s3
  s2 --> s4
  s3 --> s5
  s4 --> s5
  s2 --> s6
  s4 --> s7
  s3 --> s7
  s2 --> s8
  s6 --> s7
  s11 -.-> s1
  s9 -.-> s4
  s10 -.-> s8
  s8 --> s12
```

Solid arrows are hard dependencies. Dotted arrows mean the later sprint is safer or clearer after the earlier one, and can still be scheduled beside the WhatsApp track.

## Already true, and stays true

- Check-ins, SOS, live share, incidents, and in-app alerts exist. WhatsApp calls those services.
- Contacts already receive SMS and email. WhatsApp is an additional channel, switched on only after opt-in.
- Route safety stays a rules engine over recent Juja incidents until a later, separate decision replaces it. No sprint here trains a model.

## Sprints

The full write-up for each sprint lives in [`roadmapSprints/`](roadmapSprints/README.md).

| Sprint | Goal | Depends on |
| --- | --- | --- |
| [1. Channel foundation](roadmapSprints/sprint-01-channel-foundation.md) | Send and receive a sandbox WhatsApp message, and store it once | — |
| [2. Identity and opt-in](roadmapSprints/sprint-02-identity-and-opt-in.md) | Tie a number to a person and refuse messages they did not opt into | 1 |
| [3. Arrival watch](roadmapSprints/sprint-03-arrival-watch.md) | Tell a contact that a walk started, then that the student arrived or did not | 2 |
| [4. Contact replies](roadmapSprints/sprint-04-contact-replies.md) | Let a contact answer and update the check-in or SOS | 2 |
| [5. Welfare check](roadmapSprints/sprint-05-welfare-check.md) | Let a saved contact ask "are you safe?" | 3, 4 |
| [6. Incident intake from chat](roadmapSprints/sprint-06-incident-intake.md) | Turn text, photos, and voice notes into unverified incidents | 2 |
| [7. Escorts](roadmapSprints/sprint-07-escorts.md) | Request a walk, accept once, share a live link | 3, 4, 6 |
| [8. Alert subscriptions](roadmapSprints/sprint-08-alert-subscriptions.md) | Subscribe by message and include those numbers in admin broadcasts | 2 |
| [9. Voice SOS in the app](roadmapSprints/sprint-09-voice-sos.md) | Attach audio to an SOS. The schema field already exists and is unused | none |
| [10. Premium payments](roadmapSprints/sprint-10-premium-payments.md) | Grant premium from a payment record, not from a button | none |
| [11. Quality baseline](roadmapSprints/sprint-11-quality-baseline.md) | Tests, one check-in worker, durable uploads | can start now |
| [12. Native shell](roadmapSprints/sprint-12-native-shell.md) | A store install only if background location is still missing | 8 |

## Out of scope

- Unofficial WhatsApp libraries, browser automation of WhatsApp Web, or any client that uses a personal WhatsApp account as the bot.
- Drawing the interactive route map inside the chat. The bot sends a summary and a link to `/navigation` or `/live/:token`.
- Replacing SMS and email. They stay as the fallback when a contact has not opted in to WhatsApp.
- A second incident model for chat reports.
- Training a new route-safety model. Changing the scorer is a separate design note, not part of these sprints.

## How to read a finished sprint

A sprint is finished when its "done when" section is true in the deployed environment, the matching pages in `docs/` have been updated, and the behaviour is covered by the tests from [Sprint 11](roadmapSprints/sprint-11-quality-baseline.md) once that harness exists. Until then it stays in [`roadmapSprints/`](roadmapSprints/README.md).
