# How the sprints are implemented

Who builds each sprint. Dates are not assigned. Order and dependencies stay in the [roadmap](roadmap.md). A sprint is finished when its own "done when" section is true, the matching pages in `docs/` are updated, and the safety path is covered by the tests from [Sprint 11](roadmapSprints/sprint-11-quality-baseline.md) once that harness exists.

## People

| Person | Role | Owns |
| --- | --- | --- |
| David | Backend | The channel, the data, and the rules that must hold for every sprint |
| Ken | Fullstack | The product flow in chat and the web screen that shows the same state |
| Vanessa | UI/UX | The screens and the exact words a person sees |
| Lydia | Software engineer | Tests, media, payments screens, and the native shell |

## Rules for every sprint

- WhatsApp uses the Meta Cloud API. SMS stays on Africa's Talking for numbers that have not opted in. [Sprint 1](roadmapSprints/sprint-01-channel-foundation.md) records that choice.
- David owns the signed webhook, the `WhatsAppMessage` log, and the one outbound service. Opt-in, `STOP`, and the 24-hour window live in that service. Ken and Lydia call it.
- Vanessa's wording is the text that is submitted to Meta and the text the service sends. A business-initiated safety message is a utility template.
- The map, route drawing, and the admin dashboard stay in the web app. Chat sends a summary and a link.
- One sprint has one lead. The others listed under that sprint build a named piece of it.

## Sprint 1 — Channel foundation

**Lead.** David.

David sends and receives a sandbox message. He adds the signed webhook, the outbound service in the same shape as `smsService`, the `WhatsAppMessage` collection, idempotency on the provider id, a health check, and rejection of unsigned requests.

Lydia writes the webhook idempotency test against that route, as part of her Sprint 11 harness.

Ken and Vanessa have no build in this sprint.

## Sprint 2 — Identity and opt-in

**Lead.** David.

David links `User.phone` to a WhatsApp id after a confirmed code, stores `JOIN` and `STOP` with the time and the agreed wording, and refuses an outbound safety template when the number has not opted in. `notificationSettings.whatsapp` stays off until opt-in. The 24-hour rule is enforced in the outbound service.

Vanessa specifies the confirm-code screen, the WhatsApp setting, and the `JOIN` / `STOP` wording.

Ken builds those screens.

## Sprint 3 — Arrival watch

**Lead.** Ken.

Ken parses the small command set and the buttons, and makes the same check-in visible in the web app.

David extends the existing check-in watcher so a completed arrival, or a missed deadline, notifies the contact on WhatsApp. One active watch per student. Duration stays 5–240 minutes. If the contact has not opted in, the student is told in chat and the current SMS path still runs.

Vanessa specifies the buttons and the not-opted-in line.

## Sprint 4 — Contact replies

**Lead.** David.

David stores the contact's reply on the check-in or `EmergencyIncident.respondedBy`. `I reached them` marks the alert handled and stops further expiry nags for that event.

Ken shows the reply in the student inbox and on the admin incident and SOS views.

Vanessa specifies the buttons `On my way`, `I reached them`, and `Call security`, and the admin status.

The student is also told on WhatsApp when they are inside the 24-hour window.

## Sprint 5 — Welfare check

**Lead.** Ken.

Ken implements the three branches: `Safe`, `Need help`, and no reply. `Need help` opens the existing SOS flow, including live share when a location is available.

David limits who can start a check to a saved, opted-in contact, rate-limits the check, and sends the escalation template when the student does not answer. A stranger is refused and the student is not messaged.

Vanessa specifies the question, the three buttons, the timeout line, and the refusal.

## Sprint 6 — Incident intake from chat

**Lead.** Lydia.

Lydia accepts the text, photo, and voice note, stores the audio, and attaches a transcript. A failed transcription still saves the audio and a clear "transcript unavailable" description. The student can cancel within a few minutes.

David creates one unverified `Incident` with the same type and size limits as app uploads, and the user's last known location when it is fresh. Unverified reports keep their lower weight in the route score.

Vanessa specifies the confirmation, the cancel action, and the unverified row on the admin list.

## Sprint 7 — Escorts

**Lead.** Ken.

Ken builds the request, the accept action, the live-share link of kind `walk` in the thread, and the admin assignment.

David fans the request out to opted-in campus security numbers, enforces first acceptance, tells everyone else the request is taken, and completes the walk through the Sprint 3 arrival path. If nobody accepts, the student is offered a normal check-in.

Vanessa specifies the request, the taken line, and the admin assignment.

## Sprint 8 — Campus alert subscriptions

**Lead.** David.

David treats `JOIN` as the default campus scope, builds the broadcast audience from opted-in subscribers, sends a utility template, respects quiet hours and the existing per-type switches, and stores sent, failed, and skipped for lack of opt-in. `STOP` from Sprint 2 still wins.

Ken shows those three counts on the admin broadcast.

Vanessa specifies the template and the counts.

A subscriber does not need a SafeRoute password to receive the template.

## Sprint 9 — Voice SOS in the app

**Lead.** Lydia.

Lydia records in the browser, uploads the clip with the same care as incident images, stores the URL on `EmergencyIncident.audioRecording`, and puts that link in the contact email. SMS stays short and keeps the location link.

Vanessa specifies the recorder on the SOS screen.

David exposes the existing field and the upload target. If Sprint 6 has already landed, this sprint uses that storage.

This sprint does not depend on the WhatsApp channel.

## Sprint 10 — Premium payments

**Lead.** David.

David adds a payment document (user, provider reference, amount, status, period). Premium is granted only from a successful payment. `POST /api/premium/subscribe` stops granting premium by itself. Expiry follows the payment period. Cancel stops renewal. A refund exists only when the provider reports one. Mobile money is the likely provider. The sprint starts by choosing it, and the data model does not hard-code the vendor.

Lydia builds the pay and cancel screens.

Vanessa specifies those screens.

## Sprint 11 — Quality baseline

**Lead.** Lydia.

Lydia adds automated tests for registration and lockout, check-in expiry with SMS and email mocked, and route scoring given a fixed incident. She runs them in CI on pull requests. The webhook idempotency test lands with Sprint 1.

David moves the check-in watcher to a single worker lock, so a second API instance cannot send a second expiry SMS for the same check-in. He puts incident uploads on durable storage, or documents a volume, so a redeploy does not delete evidence.

This sprint can proceed beside the channel work. It is the harness the other sprints are measured against.

## Sprint 12 — Native shell

**Lead.** Ken, with Lydia.

Ken and Lydia wrap the existing web app. Capacitor is the candidate. Background location is the acceptance test: a live share keeps updating while the app is not in the foreground.

Vanessa does not redraw the screens in another toolkit.

If WhatsApp and the PWA already cover the journeys, the sprint is closed without a store build.
