# API

Base path: `/api`. The frontend builds this from `VITE_BACKEND_URL` (`frontend/src/config/backend.ts`).

Authenticated routes expect `Authorization: Bearer <accessToken>`. `protect` loads the user and rejects unverified email with `403` and `code: EMAIL_NOT_VERIFIED`. Admin routes also require `role: admin`.

JSON bodies are limited to 1 MB. Incident images are multipart.

## Health

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| GET | `/api/health` | Public | `{ status: "ok" }`. Skips the global rate limit |
| GET | `/api/whatsapp/health` | Public | Readiness of the selected WhatsApp provider. `{ status, provider, sandboxNumber }`. `provider` is `meta` or `twilio` (from `WHATSAPP_PROVIDER`). `status` is `ok` or `unconfigured`. No tokens |

## WhatsApp — `/api/whatsapp`

The webhooks are public and signed by the provider. Each signed inbound message is stored once, tied to a `WhatsAppIdentity`, read as a command, and answered once (see [Commands](#whatsapp-commands)). The account routes need a verified user.

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| POST | `/link` | Verified user | Start linking the caller's WhatsApp. `201 { code, command, expiresAt, botNumber, waLink }`: an 8-character code valid for 15 minutes, the `LINK <code>` text to send, and a `wa.me` link that pre-fills it. Revokes the caller's previous open code. More than 10 codes an hour gets `429` |
| GET | `/status` | Verified user | `{ linked, optIn: { status, at, source }, profileName, phoneKnown, windowOpen, enabled, pendingCodeExpiresAt, botNumber }`. `enabled` is `notificationSettings.whatsapp` |
| DELETE | `/link` | Verified user | Disconnect: the WhatsApp no longer belongs to this account and `notificationSettings.whatsapp` turns off. The person's own consent record stays. Returns the new status |

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| GET | `/webhook` | Meta verify token | Handshake. Query `hub.mode=subscribe`, `hub.verify_token`, `hub.challenge`. The body of a match is the challenge, as text |
| POST | `/webhook` | `X-Hub-Signature-256` over the raw body, HMAC-SHA256 with `WHATSAPP_APP_SECRET` | Store the inbound `WhatsAppMessage` and a `pending` outbound row for the reply, answer `200`, then send the reply. The response does not wait for Meta. A send failure marks the outbound row `failed` and does not change the response. A second delivery of the same provider id does not create a second row or a second send, even while the first send is in flight. Status callbacks move the outbound row forward only (see [data model](data-model.md#whatsappmessage)). Unsigned requests are rejected and logged. A database error returns `500`, so Meta retries. Returns `404` unless `WHATSAPP_PROVIDER` is `meta` |
| POST | `/twilio/webhook` | `X-Twilio-Signature`: HMAC-SHA1 with `TWILIO_AUTH_TOKEN` over `TWILIO_WEBHOOK_URL` + path + query, then each form field name and value in sorted order | Twilio inbound message, `application/x-www-form-urlencoded`. Same storage as the Meta webhook: `MessageSid` is the provider id, the inbound row and the `pending` reply claim are written, the response is empty TwiML (`<Response></Response>`), and the reply is sent afterwards through the Messages API. A repeated `MessageSid` adds no row and no send. Unsigned or invalid requests get `403` and are logged. Returns `404` unless `WHATSAPP_PROVIDER` is `twilio` |
| POST | `/twilio/status` | Same Twilio signature | Twilio status callback. `sent`, `delivered`, `read` apply as they are; `failed`, `undelivered`, `canceled` become `failed` with the `ErrorCode`; `queued`, `accepted`, `scheduled`, `sending` are skipped. Forward-only, like Meta statuses. Answers `200` with no body |

Only the selected provider's webhooks are open, so a reply always goes out through the provider that received the message.

### WhatsApp commands

| Message | Effect | Reply |
| --- | --- | --- |
| `LINK <code>` | Uses a code from `POST /api/whatsapp/link` (links the sender to that user) or from a contact invite (links the sender to that contact). Opts the sender in | Connected, or one generic refusal for any wrong, expired, used or revoked code, or when rate-limited |
| `JOIN`, `START` | Opt in | Confirmation, or "already receiving" |
| `STOP`, `UNSUBSCRIBE`, `OPT OUT` | Opt out | The STOP confirmation, the only message an opted-out person receives |
| `HELP` | — | The command list |
| `WALK <minutes> to <place> tell <contact>[, <contact>]` | Starts a check-in (5–240 minutes) for the linked student, with those saved contacts (matched by name or relationship). Also understands `Walking to hostel, tell Mum, 20 min` | Started, with how each contact will hear. Without `tell`, or with a name that matches no contact, it asks and starts nothing |
| `ARRIVED`, `I ARRIVED` | Completes the active check-in, or one that expired in the last 24 hours (late arrival) | Confirmation |
| `EXTEND [minutes]` | Adds 5–60 minutes (default 15), never past 240 in total | New deadline |
| `CANCEL` | Ends the active check-in; contacts are told it was cancelled | Confirmation |
| `STATUS` | — | Time left and how each contact was told |
| `CLOSE SOS` | The student closes every SOS they have open | Confirmation; the contacts who got the SOS on WhatsApp hear they say they are safe |
| `SAFE` (`I'M SAFE`), `NEED HELP` (`I NEED HELP`, `HELP ME`), `CALL ME` | The student answers every open [welfare check](alerts-and-realtime.md#welfare-check). `SAFE` never closes an SOS. `NEED HELP` opens an SOS unless one is already open, even when no check is open | Confirmation. With an SOS open, `SAFE` adds "Your SOS is still open. Reply CLOSE SOS to end it." A contact sending these is told they are for the person being checked on |
| `SOS` | The student opens an SOS (the same as `NEED HELP`) | Confirmation; "already open" if one is |
| `REPORT [type word] <what happened>` | A linked, opted-in student reports an incident: one unverified `Incident` with `source: whatsapp` (see [Incident reports from WhatsApp](alerts-and-realtime.md#incident-reports-from-whatsapp)). Also as a photo caption | "Report saved…", with how to add a location and media, `CANCEL REPORT` within 5 minutes, and "For an emergency, send SOS or call 999." |
| A photo, a voice note or a location pin | Within 10 minutes of `REPORT`: attached to that report. With no report open: not stored | Photos and voice notes: one message after they are checked (added, or why not). Pin: "Location added" |
| `CANCEL REPORT` | Within 5 minutes: deletes the report's text, media and transcript; a tombstone is kept | Confirmation, or "too late, ask an admin" |
| `CHECK`, `CHECK ON <name>`, `CHECK <n>` | A saved, opted-in contact asks SafeRoute to check on a student (a contact of several students names one, or picks from a numbered list stored for 10 minutes) | "We asked <name> if they are safe…". Anyone not allowed gets one refusal that never says why; also "not available for this person" (checks switched off), "already running", or a limit |
| `ON MY WAY` (`OMW`), `REACHED` (`I REACHED THEM`), `SECURITY` (`CALL SECURITY`), optionally with a number | A contact answers an alert they received (see [Contact replies](alerts-and-realtime.md#contact-replies)) | Confirmation; for `SECURITY`, the campus security number, or 999 and 112 when none is configured |
| Anything else | — | The acknowledgement with a pointer to `HELP` |

`WALK`, `ARRIVED`, `EXTEND`, `CANCEL` and `STATUS` act only on check-ins of the user that WhatsApp is linked to. A contact's WhatsApp is not linked to the student, so a contact sending `ARRIVED` changes nothing. A retried `WALK` webhook does not start a second check-in.

Every opt-in and opt-out is stored with the time, source (`whatsapp` or `app`), the exact wording, its version, and the provider message id, so a retried webhook applies once. Failed `LINK` attempts are limited to 5 per 15 minutes per BSUID, per phone and per sending address, and 100 per 15 minutes across all senders. The Twilio Sandbox handles `join` and `stop` itself; see [Using the Twilio Sandbox](development.md#using-the-twilio-sandbox).

Replies are free-form, so they need the 24-hour window, and nobody is replied to after `STOP` except with the STOP confirmation. All reply text is placeholder wording in `backend/services/whatsappWording.js`.

## Auth — `/api/auth`

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| POST | `/register` | Public, 5 per hour per IP | Create account and send verification email |
| POST | `/login` | Public, 10 per 15 min per IP | Access token and refresh token. Locked after 5 bad passwords for 15 minutes |
| GET | `/verify-email/:token` | Public | Confirm the address |
| POST | `/resend-verification` | Public | Send another verification link |
| POST | `/forgot-password` | Public, 3 per hour per IP | Send a reset link |
| POST | `/reset-password/:token` | Public | Set a new password. Reuse of the last five hashes is rejected |
| GET | `/verify` | Bearer | Check the access token |
| POST | `/refresh` | Public, body carries the refresh token | Rotate the session |
| POST | `/logout` | Public | Clear the stored refresh hash |
| GET | `/me` | User | Current profile |

Registration requires a 3–30 character alphanumeric username, a valid email, first and last name, and a password of at least 12 characters with upper, lower, digit, and symbol, outside the common-password list.

Access tokens default to 15 days (`JWT_EXPIRES_IN`). Refresh tokens default to 90 days (`JWT_REFRESH_EXPIRES_IN`, form `90d`).

## Users — `/api/users`

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| PUT | `/profile` | User | Update profile fields |
| DELETE | `/profile` | User | Delete the account |

## Settings — `/api/user`

All routes require a verified user.

| Method | Path | Purpose |
| --- | --- | --- |
| GET, PUT | `/profile` | Read or update profile. Email changes re-verify |
| GET, PUT | `/settings` | Theme, units, route priority, sharing toggles |
| POST | `/location` | Store `lastKnownLocation` for nearby alerts |
| GET, PUT | `/notifications` | Notification switches, and `welfareChecks` (default `true`: saved contacts may start a welfare check). `whatsapp` defaults to `false`. Setting it to `true` needs a linked WhatsApp (`409 { code: "WHATSAPP_NOT_LINKED" }` otherwise) and records an opt-in from the app; `false` records an opt-out from the app |
| GET, PUT | `/preferences` and `/safety-preferences` | Same handlers |
| GET, POST, DELETE | `/locations` and `/saved-locations` | Saved places. DELETE uses `/:id` |

## Contacts — `/api/contacts`

All routes require a verified user. Maximum five contacts.

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/` | List the caller's contacts. Each has `whatsapp: { status, displayName, linkedAt, inviteExpiresAt }`; `status` is `not_invited`, `invited`, `linked` or `opted_out`, and `displayName` is the WhatsApp name the contact linked as |
| POST | `/` | Create. Body: `name`, `phone`, optional `email`, `relationship` |
| PUT | `/:id` | Update one contact owned by the caller. A new phone number drops the contact's WhatsApp link and revokes its open invite |
| DELETE | `/:id` | Delete one contact owned by the caller, and revoke its open invite |
| POST | `/:id/whatsapp-invite` | `201 { code, command, expiresAt, botNumber, waLink, shareText }`: a 7-day `LINK` code for this contact and a message to forward to them. Revokes the contact's previous open invite. `404` for someone else's contact |
| DELETE | `/:id/whatsapp` | Unlink the contact's WhatsApp and revoke its open invite. The used code can never link again. Returns the contact with its `whatsapp` block |

Linked, opted-in contacts are told about check-ins and SOS on WhatsApp (see [check-ins](#check-ins--apicheckins) and [emergency](#emergency--apiemergency)). SOS and missed check-ins still go out by SMS and email to every contact, as before.

## Check-ins — `/api/checkins`

All routes require a verified user. Starting a check-in completes any other active check-in for that user (`endReason: replaced`), checks that every contact belongs to the caller, and tells linked, opted-in WhatsApp contacts that it started.

| Method | Path | Purpose |
| --- | --- | --- |
| POST | `/start` | Body: `location` (label), `duration` (5–240 minutes), `contactsNotified` (at least one id), optional `shareLive`, optional `coords` |
| GET | `/` | History. Each check-in has `source` (`web` or `whatsapp`), `endReason`, and `whatsappNotifications: [{ contactId, event, status, reason, at }]` |
| GET | `/active` | Current check-in, if any, with the same fields |
| POST | `/:id/complete` | Arrived. An active check-in ends as `arrived` and stops a linked live share; one that expired in the last 24 hours ends as `arrived_late` and WhatsApp contacts get "arrived safely (late)" once. Anything else gets `409` (`code: already_ended` or `too_old`) |
| POST | `/:id/cancel` | End an active check-in without arriving (`endReason: cancelled`); WhatsApp contacts are told. `409` if it is not active |
| POST | `/:id/extend` | Body: optional `extraDuration` minutes (default 15, allowed 5–60). Only while active, and never past 240 minutes in total (`400`, `code: too_long`). Extends a linked live share |
| DELETE | `/history` | Delete completed and expired rows |
| DELETE | `/:id` | Delete one row owned by the caller |

## Incidents — `/api/incidents`

`router.use(protect)` is registered first, so every route below needs a verified user, including `/nearby`.

| Method | Path | Purpose |
| --- | --- | --- |
| POST | `/` | Multipart. Fields plus up to 5 images, 5 MB each, png/jpg/jpeg/gif (checked by file extension) |
| GET | `/` | List incidents |
| GET | `/my` | The caller's reports |
| GET | `/nearby` | Incidents near a point. Query uses lat, lng, and a radius. Returns `type`, `description`, `severity`, `location`, `createdAt`, `images`, `isVerified`. A WhatsApp report's photos are in `images` only once an admin verified it; a report without a location is never returned |
| PUT | `/:id` | Update the caller's own report (`description`, `severity`). `isVerified` is ignored: only an admin verifies |
| DELETE | `/:id` | Delete a report |

Creating an incident notifies nearby users (about 3 km, location fresh within 24 hours, cap 200) and emits `new-incident` on their socket room. A WhatsApp report does this only after its 5-minute cancel window, and only if it has a location.

`GET /` populates the reporter's `username`, `firstName` and `lastName` for every signed-in user, for app and WhatsApp reports alike; it never returns a phone number, the WhatsApp identity, the media or the transcript.

## Emergency — `/api/emergency`

All routes require a verified user.

| Method | Path | Purpose |
| --- | --- | --- |
| POST | `/sos` | Body may include `location` (`lat`, `lng`), `locationDescription`, `additionalInfo`, and `emergencyContacts`. Missing contacts fall back to the user's contact book. A missing pin is allowed. SMS and email go to every contact; linked, opted-in contacts also get it on WhatsApp, in the background (the response never waits on WhatsApp). Same path (`sosService.triggerSos`) as a welfare check's `NEED HELP` |
| GET | `/incidents` | The caller's SOS history, with `respondedBy` (contact replies) and `contactReachedAt` / `contactReachedByName` |
| PATCH | `/incidents/:id/status` | Set `resolved` (the student confirms they are safe: closes it once and tells the contacts who got it on WhatsApp) or `cancelled` |
| GET | `/active` | The caller's active SOS, if any, with contact replies |

An SOS is closed only by the student (this route, or `CLOSE SOS` on WhatsApp) or by an admin. `SAFE` answers a welfare check and never closes an SOS. A contact replying `REACHED` records "contact reached" and leaves it open.

SOS sends SMS (with a maps link when a pin exists) and email, and can open a live-share session.

## Welfare — `/api/welfare`

All routes require a verified user and act only on the caller's own checks.

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/open` | Checks waiting for the caller's answer: `pending`, or `escalated` in the last 24 hours |
| POST | `/:id/answer` | Body `answer` (`safe`, `need_help`, `call_me`) and, for `need_help`, optional `location` (`lat`, `lng`). Records the answer (late if the check already escalated). `need_help` opens an SOS unless one is open, even if the check was already answered. `400` for another answer, `404` for someone else's check, `409` when the check is already answered |
| GET | `/history` | The caller's checks from the last 30 days (up to 50): who asked, when, status, answer, and who said they reached them. Shown whatever the `welfareChecks` setting is |

## Live share — `/api/live-share`

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| GET | `/public/:token` | Public | Public view. 30 requests per minute per IP |
| GET | `/active` | User | The caller's active session, including `liveUrl` |
| GET | `/watching` | User | Sessions the caller was invited to |
| POST | `/start` | User | Body: `kind` (`sos`, `checkin`, `walk`), optional `destination`, `includeLocation`, `checkinId`, `incidentId`, invite lists |
| POST | `/:id/ping` | User | Body: `lat`, `lng`, optional `accuracy` |
| POST | `/:id/stop` | User | End the session |
| POST | `/:id/invite` | User | Add people, up to 8 invites |

Owner and invited-user routes share a tighter limiter: 90 requests per minute. The same limiter covers `/api/locations`, `POST /api/routes/calculate`, and `POST /api/user/location`.

## Routes — `/api/routes`

`router.use(protect)` runs before `/nearby`, so that route also requires a verified user.

| Method | Path | Purpose |
| --- | --- | --- |
| POST | `/calculate` | Body: start and end `{ lat, lng }`, optional `routePriority`. Does not persist |
| POST | `/` | Save a route |
| GET | `/` | The caller's saved routes |
| DELETE | `/all` | Delete all of the caller's saved routes |
| GET | `/nearby` | Routes near a point |
| GET | `/:id` | One route |
| PUT | `/:id` | Update |
| DELETE | `/:id` | Delete |

## Locations — `/api/locations`

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| GET | `/search` | User | Text search over the campus directory |
| POST | `/log-visit` | User | Increment `visitCount` for a location |

Seed data is loaded with `npm run seed:locations` from `backend/`.

## Notifications — `/api/notifications`

All routes require a verified user.

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/` | Paged inbox |
| GET | `/unread-count` | Count |
| PUT | `/read-all` | Mark all read |
| PUT | `/bulk` | Body: 1–100 ids and an action |
| GET | `/:id` | One notification visible to the caller |
| PUT | `/:id/read` | Mark read |
| PUT | `/:id/unread` | Mark unread |
| DELETE | `/:id` | Delete a personal row, or hide a shared row. Emits `notification-deleted` |

## Push — `/api/push`

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| GET | `/vapid-public-key` | Public | Key the browser uses to subscribe |
| POST | `/subscribe` | User | Store the PushSubscription. One row per user |
| POST | `/unsubscribe` | User | Remove it |
| POST | `/test` | User | Send a test push to the caller |

## Analytics — `/api/analytics`

All routes require a verified user. These power the in-app analytics page, not the admin reports.

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/trends` | Incident counts over time |
| GET | `/hotspots` | Clustered incident locations |
| GET | `/stats` | Totals by type and severity |
| GET | `/insights` | Derived safety notes |
| POST | `/proactive-alert` | Create a proactive alert from the caller's context |

## Premium — `/api/premium`

All routes require a verified user. Subscribe and cancel only flip flags.

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/` | `isPremium`, `premiumExpiry`, `hasActiveSubscription` |
| POST | `/subscribe` | Set premium for one month |
| POST | `/cancel` | Clear premium |

## Support — `/api/support`

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| POST | `/` | User | Body: `subject`, `message`. Creates an open ticket |

## Admin — `/api/admin`

Every route is `protect` plus `isAdmin`.

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/dashboard` | Counts of users, incidents, and routes |
| GET | `/users` | Paged users |
| GET | `/users/:id` | One user |
| PUT | `/users/:id` | Update role, active flag, notes |
| DELETE | `/users/:id` | Delete a user |
| GET | `/incidents` | Paged incident reports, with the reporter's email. A WhatsApp report adds `source`, `locationSource`, `transcript` / `transcriptStatus` (machine-generated, unverified) and `media` (`kind`, `status`, `url`, `durationSec`; a voice note past retention is `deleted`) |
| PUT | `/incidents/:id` | `isVerified` (true or false) verifies a report; a WhatsApp report's photos are public only while it is verified. `status` and `notes` are accepted but the model has no such fields, so they are not saved |
| DELETE | `/incidents/:id` | Delete a report |
| POST | `/broadcast` | Body: `title`, `message`, optional `type`, optional `targetRole`. Writes an inbox row and push for each match. `force` ignores per-type switches |
| GET | `/reports/users` | User report |
| GET | `/reports/incidents` | Incident report |
| GET | `/logs` | Recent incidents, labelled as activity. Not an audit log |
| GET | `/emergencies` | Open SOS and SOS from the last 7 days, missed check-ins from the last 7 days, and welfare checks that got no answer in time in the last 7 days (`welfareChecks`), each with the latest contact reply, "contact reached" / "handled", and who closed or answered it |
| POST | `/emergencies/:id/close` | Close an open SOS as an admin (`resolvedBy: admin`); the student is told in the app. `409` if it is not open |

## Static files

`GET /uploads/<filename>` serves incident images from `backend/uploads`. Filenames are the upload timestamp plus the original name.

## Media — `/api/media`

`GET /api/media/<publicId>` serves a photo or voice note of a WhatsApp report from GridFS, by an unguessable 32-character id. A photo of a verified report is public (like `/uploads`). A photo of an unverified report, and every voice note, needs an admin bearer token (`401` without a token, `403` for anyone else, including the reporter). Unknown or deleted files are `404`.

## Rate limits

| Scope | Window | Max |
| --- | --- | --- |
| Most `/api` routes | 15 minutes | 400 |
| Live share (except public), locations, route calculate, location ping | 1 minute | 90 |
| Public live share | 1 minute | 30 |
| Login | 15 minutes | 10 |
| Register | 1 hour | 5 |
| Password reset | 1 hour | 3 |

`/api/health`, `POST`/`GET` `/api/whatsapp/webhook`, and `/api/whatsapp/twilio/*` are excluded from the global limiter. The webhooks are authenticated by the provider signature, not by the IP limit.

## Error shape

Auth middleware returns `{ message }` and sometimes `code`. Validation returns `{ message: "Validation failed", errors: [{ field, message }] }`. The final error middleware returns `500` with `{ message, error }`. There is no single envelope around every success response: some handlers return the document, others return `{ success, data }`.
