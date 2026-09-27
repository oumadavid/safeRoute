# Sprint 10 — Premium payments

**Status.** Not started. This work is not in the repository.

**Length.** About two weeks.

**Goal.** Premium means a recorded payment, not a button that sets `isPremium` for a month.

## Build

- Pick a provider. For this user base, mobile money is the likely fit. The sprint starts with that decision, not with a hard-coded vendor in the data model.
- A payment document: user, provider reference, amount, status, period.
- `POST /api/premium/subscribe` stops granting premium by itself.
- Expiry is driven by the payment period. The current cancel route remains, and it stops renewal rather than pretending a charge was refunded unless the provider says so.

## Done when

Premium is granted only from a successful payment record, and cancelling stops renewal without inventing a refund.

## Depends on

None. Do it when premium is actually offered. Until then, the [overview](../overview.md) stands: the flag is a stub.

Clearer after [Sprint 8 — Campus alert subscriptions](sprint-08-alert-subscriptions.md) only if paid plans change who receives broadcasts. That is not required to start.

## Related

- [Roadmap](../roadmap.md)
- [API](../api.md) — current premium routes only flip flags
