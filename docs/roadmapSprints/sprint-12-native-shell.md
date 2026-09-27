# Sprint 12 — Native shell

**Status.** Not started. This work is not in the repository. Drop this sprint if WhatsApp plus the PWA already cover the journeys.

**Length.** About two weeks.

**Goal.** A store install only if the PWA and WhatsApp still leave a gap, mainly reliable background location for an escort or a long live share.

## Build

- Wrap the existing web app. Capacitor is the candidate already named in the root README.
- Do not rewrite screens in another UI toolkit as part of this sprint.
- Background location is the acceptance test. A shell that only adds an icon is not worth shipping.

## Done when

Background location keeps a live share updating while the app is not in the foreground, on a device install. If that gap is already closed by the PWA and WhatsApp, this sprint is closed without a store build.

## Depends on

- [Sprint 8 — Campus alert subscriptions](sprint-08-alert-subscriptions.md), so the team has seen whether people still need an install.

## Related

- [Roadmap](../roadmap.md)
- [Frontend](../frontend.md) — the current client is already a PWA
