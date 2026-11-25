# Sprint 11 — Quality baseline

**Status.** Started. The backend test harness is in the repository (`npm test`: `node:test`, supertest, `mongodb-memory-server`, with `app.js` split from `server.js`), and it covers the WhatsApp channel, including webhook idempotency. It runs in CI as **Backend tests**, not yet a required check. Registration and lockout, check-in expiry, route scoring, the single check-in worker and durable uploads are not done.

**Length.** About two weeks.

**Goal.** The safety paths can be changed without discovering regressions only in production.

## Build

- Automated tests for registration and lockout, check-in expiry (SMS and email mocked), route scoring given a fixed incident, and webhook idempotency once [Sprint 1](sprint-01-channel-foundation.md) exists.
- Run those tests in CI on pull requests.
- Move the check-in watcher to a single worker lock so two API instances cannot double-send.
- Put incident uploads on durable storage, or document a volume, so a redeploy does not delete evidence.

## Done when

A pull request runs the safety-path tests, a second API instance cannot send a second expiry SMS for the same check-in, and incident images survive a redeploy.

## Depends on

Can start immediately. Webhook tests wait for [Sprint 1 — Channel foundation](sprint-01-channel-foundation.md). This sprint should not be left until the end if more than one person is changing the API.

## Related

- [Roadmap](../roadmap.md)
- [Development](../development.md) — how to run `npm test`
