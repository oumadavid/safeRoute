# Sprint 8 — Campus alert subscriptions

**Status.** Not started. This work is not in the repository.

**Length.** About two weeks.

**Goal.** A person can subscribe to area alerts by messaging the bot, and an admin broadcast can include those subscribers.

## Build

- `JOIN` selects a default campus scope. Later keywords can narrow it. `STOP` from [Sprint 2](sprint-02-identity-and-opt-in.md) still wins.
- Admin broadcast gains a WhatsApp audience made of opted-in subscribers. Sending uses a utility template, not a free-form blast.
- Quiet hours and the existing per-type switches are respected.
- Delivery counts are stored on the broadcast so the admin sees sent, failed, and skipped for lack of opt-in.

## Done when

A subscriber who never created a password receives a template when an admin broadcasts, and a user who sent `STOP` does not.

## Depends on

- [Sprint 2 — Identity and opt-in](sprint-02-identity-and-opt-in.md)

Operationally better after the message log has been used in earlier sprints.

## Unlocks

- [Sprint 12 — Native shell](sprint-12-native-shell.md) waits on this sprint to see whether people still need an install

## Related

- [Roadmap](../roadmap.md)
