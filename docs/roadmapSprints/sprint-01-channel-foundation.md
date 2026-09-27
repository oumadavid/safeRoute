# Sprint 1 — Channel foundation

**Status.** Not started. This work is not in the repository.

**Length.** About two weeks.

**Goal.** The API can receive a WhatsApp message and send one back, in a sandbox, with a written record of every message.

## Build

- Choose the provider and write the decision down. Africa's Talking is the default candidate because SMS already uses it. Meta's Cloud API is the other acceptable option. Both sit on the official WhatsApp Business platform.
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
