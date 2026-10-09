# Sprint 1 — Channel foundation

**Status.** In progress. The webhook, outbound send, and message log are in the repository. This sprint is not finished until the sandbox proof in "Done when" has been seen.

**Length.** About two weeks.

**Goal.** The API can receive a WhatsApp message and send one back, in a sandbox, with a written record of every message.

## Build

- Provider: Meta Cloud API. SMS stays on Africa's Talking. The choice is recorded here and in [CONTRIBUTING.md](../../CONTRIBUTING.md).
- Inbound webhook route, verified with the provider's signature.
- Outbound service with the same shape as `smsService`: one function in, one provider call out.
- A `WhatsAppMessage` collection: direction, phone, provider id, body summary, status, timestamps. Store ids so a retried webhook does not apply twice.
- A health check and a sandbox number for development.
- Reject and log unsigned requests.

## Done when

A developer can text the sandbox number and see one inbound row and one outbound row. No product command is required yet. A second delivery of the same provider event does not create a second row.

## Depends on

Nothing in this roadmap.

## Unlocks

- [Sprint 2 — Identity and opt-in](sprint-02-identity-and-opt-in.md)
- Webhook idempotency tests in [Sprint 11 — Quality baseline](sprint-11-quality-baseline.md)

## Related

- [Roadmap](../roadmap.md)
- [Security](../security.md) — webhook signature checks belong in this sprint, before any message is sent
