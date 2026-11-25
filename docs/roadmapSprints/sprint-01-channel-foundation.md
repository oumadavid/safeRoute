# Sprint 1 — Channel foundation

**Status.** Done on the Twilio Sandbox. The "Done when" proof was seen on the deployed app on 2026-11-25 with `WHATSAPP_PROVIDER=twilio`: a message to the Sandbox number gave one inbound row and one outbound row, and a repeated delivery added none. The provider named below is Meta; whether the Twilio proof also closes this sprint, or the same check must be repeated on a Meta number, is an open decision for the team (see CONTRIBUTING, "Channel boundaries").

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
