# Alerts and realtime

A safety event can reach someone through four channels. WhatsApp is not one of them yet.

| Channel | Who receives it | When |
| --- | --- | --- |
| In-app inbox plus Socket.IO | A signed-in user with the app open | `notificationService.notifyUser` |
| Web Push | A user who accepted push and has a stored subscription | Same service, unless `notificationSettings.push` is false |
| Email via Brevo | The address on a contact, or the user for account mail | Check-in expiry, SOS, live-share invite, verify, reset |
| SMS via Africa's Talking | The phone on a contact | SOS, and check-in expiry |

Account email (verification and password reset) is not a safety alert. If `BREVO_API_KEY` is missing, the API prints the message to the server log and does not throw. If Africa's Talking keys are missing, SMS throws and the caller logs the error. The check-in is still marked expired.

## Socket.IO

The browser connects to the API origin with `auth.token`. A bad token does not disconnect the socket. Public live-map viewers connect without one.

### Client to server

| Event | Payload | Effect |
| --- | --- | --- |
| `join-user-room` | user id | Joins `user-<id>` only when the token's id matches |
| `join-live` | token string, length 16–80 | Joins `live-<token>` |

### Server to client

| Event | Room | Payload |
| --- | --- | --- |
| `new-notification` | `user-<id>` | Serialised notification |
| `notification-deleted` | `user-<id>` | `{ notificationId }` |
| `new-incident` | `user-<id>` | `{ incident }` for users near a new report |
| `live-location` | `live-<token>` | Public share: name, kind, status, expiry, destination, location, trail |

There is no client event for sending chat or location. Location updates are HTTP pings to `POST /api/live-share/:id/ping`, and the server then emits `live-location`.

## How a notification is delivered

```mermaid
sequenceDiagram
  participant Source as Check-in, incident, or admin
  participant Notify as notificationService
  participant Mongo
  participant Socket
  participant Push as Web Push

  Source->>Notify: notifyUser
  Notify->>Mongo: Load user and preferences
  alt Inactive, or this type is off
    Notify-->>Source: skipped
  else Allowed
    Notify->>Mongo: Insert inbox row
    Notify->>Socket: new-notification
    Notify->>Push: send, if push is on
  end
```

Nearby incident alerts use users whose `lastKnownLocation` is within about 3 km and was updated in the last 24 hours, capped at 200 people. The home map posts that location with `POST /api/user/location` while sharing is enabled.

Per-type switches are listed in [Data model](data-model.md). Admin broadcast passes `force: true`, so those switches do not block it. `push: false` still blocks push.

## Check-in watcher

Every 60 seconds the API process runs `checkinWatcher.runOnce` (`services/checkinWatcher.js`):

1. Finds active check-ins whose `endTime` is within the next 10 minutes and whose `reminderSent` is not true. Claims each one (`reminderSent` false → true in one update) and notifies the student (`checkin_reminder`, link `/safe-checkin`).
2. Finds active check-ins with `endTime` in the past. Claims each one (`active` → `expired`, with `expiredAt`, in one update); only the run that claims it continues. Stops a live share linked by check-in id. Notifies the student (`checkin_expired`). For each populated contact, sends SMS and email when that field is present. Then sends the WhatsApp "not arrived" alert to linked, opted-in contacts and a note to the student on WhatsApp.
3. Expires live shares whose `expiresAt` has passed.
4. Marks WhatsApp check-in messages still `pending` 10 minutes after their claim as failed (`interrupted`). They are not re-sent, because the provider may already have accepted them.

Because each check-in is claimed before anything is sent, overlapping runs or a second API instance no longer send a second expiry SMS, email or WhatsApp alert. SMS and email never wait on WhatsApp: they are started before the WhatsApp step and do not depend on its claim.

Contacts are not Socket.IO users. They get SMS, email and, when linked and opted in, WhatsApp.

### Arrival watch on WhatsApp

A check-in started in the web app or with `WALK` on WhatsApp is the same check-in. WhatsApp contacts (linked and opted in) are told about it through `checkinNotifier`, once per contact and event (`CheckinNotification`):

| Event | When | Channels |
| --- | --- | --- |
| started | Check-in starts (web or `WALK`) | WhatsApp only |
| arrived | Completed in the web app or with `ARRIVED` | WhatsApp only |
| arrived late | Completed within 24 hours after it expired | WhatsApp only; the "not arrived" alert is never re-sent |
| cancelled | `CANCEL` or `POST /api/checkins/:id/cancel` | WhatsApp only |
| not arrived | The watcher expires it | WhatsApp **and** SMS and email, as before |

For a WhatsApp-only event, a contact who cannot be reached (not linked, not opted in, opted out, or outside their 24-hour window with no approved template) is reported to the student on WhatsApp; the web app shows the same per contact. Each message uses an approved template when one is configured (`TWILIO_CONTENT_SID_*`), otherwise a free-form message inside the contact's 24-hour window.

**Why the expiry alert goes on WhatsApp and SMS.** The roadmap describes SMS as the fallback for contacts who have not opted in to WhatsApp. For the missed check-in alert SafeRoute sends both to a WhatsApp contact: a WhatsApp message can be accepted and still never arrive (an `undelivered` status can come minutes later, or the contact's window may have closed), and this is the one message that must reach someone. SMS also does not depend on the contact having messaged SafeRoute in the last 24 hours. The lower-stakes events (started, arrived, arrived late, cancelled) stay WhatsApp-only so a contact is not messaged twice.

## Live share

```mermaid
sequenceDiagram
  participant Student
  participant API
  participant Watcher
  participant Contact

  Student->>API: POST /api/live-share/start
  API-->>Student: token and liveUrl
  API->>Contact: Email invite when an address was included
  Watcher->>API: GET /api/live-share/public/:token
  Watcher->>API: Socket join-live
  loop While the session is active
    Student->>API: POST /api/live-share/:id/ping
    API->>Watcher: live-location
  end
```

A ping newer than 90 seconds is marked `live` on the public payload. The trail keeps at most 40 points.

Default durations: SOS 45 minutes, check-in and walk 30 minutes. The check-in watcher stops the share when the check-in expires.

## SMS text

SOS with a pin: `SOS: <name> needs help. Live location: <url>`.

SOS without a pin: tells the contact to call the student or 999. 999 is the text in `smsService.js`.

Missed check-in: `SafeRoute: <name> missed their safety check-in.` plus the location label when one was stored.

Numbers are converted toward `+254` before send (`toE164Kenya`).

### SOS on WhatsApp

An SOS goes to every contact by SMS and email, as before, and also on WhatsApp to linked, opted-in contacts (`SosNotification`, one per contact). The WhatsApp alert runs separately in the background: the SOS response and the SMS and email never wait on it or depend on it succeeding. The reason for sending both is the same as for the missed check-in alert above.

### Contact replies

A contact answers an alert they received on WhatsApp with `ON MY WAY`, `REACHED` or `SECURITY` (see [API](api.md#whatsapp-commands)). Buttons on a production sender send the same text.

- **Which alert.** A reply applies only to an alert that contact actually received (their WhatsApp message for it was accepted or delivered) in the last 24 hours, for a missed check-in that is still expired or an SOS that is still active. With more than one, the contact gets a numbered list, stored for 10 minutes; `REACHED 2` always refers to that stored list, so a new alert in between cannot shift the numbers. Every reply is kept (`ContactResponse`).
- **ON MY WAY** is saved on the check-in or SOS; the student is told.
- **REACHED on a missed check-in** marks it *handled*, once (an atomic update: of two simultaneous replies the first sets it; the second is still recorded). The check-in still ends only when the student arrives.
- **REACHED on an SOS** records *contact reached* (visible to the student and admins, both notified). It does **not** resolve the SOS: it stays open until the student confirms they are safe (`SAFE` on WhatsApp, or the "I'm safe" button) or an admin closes it.
- **REACHED** also tells the other contacts, once, "<name> says they have reached <student>". The wording is attributed to the contact and never says the student is safe.
- **SECURITY** sends the contact `CAMPUS_SECURITY_PHONE`. If it is not set, the reply says the campus number is not set up and gives Kenya's national emergency numbers, 999 and 112; SafeRoute never sends a made-up number. Admins are notified.
- **The student** gets an inbox notification for every reply (`contact_reply`, always on: there is no switch for it) and, inside their 24-hour window, a WhatsApp note.
- **Admins** get an inbox notification for `SECURITY` and for a contact reaching a student on SOS, and see everything in the admin "SOS & alerts" tab.

**Handled is not resolved.** Anything that escalates later (for example the Sprint 5 welfare-check escalation) must check whether the check-in or SOS is *resolved* (`isResolved` in `services/contactReplyEffects.js`: a check-in that is completed, an SOS that is resolved or cancelled), never whether a contact said they handled or reached it.

## WhatsApp

Separate from SMS, which stays on Africa's Talking. `WHATSAPP_PROVIDER` picks `meta` (default) or `twilio`. The selected provider's webhook (`POST /api/whatsapp/webhook` for Meta, `POST /api/whatsapp/twilio/webhook` for Twilio) accepts a signed request, stores one inbound `WhatsAppMessage` and a `pending` outbound row, and answers. The reply to the person's command (`LINK`, `START`, `STOP`, `HELP`) is then sent in the background through the same provider; a failed send marks the row `failed` and is logged with the provider's error. It does not start a check-in or an SOS.

Users and contacts can link and opt in (see [API](api.md#whatsapp-commands)), and the outbound service refuses any non-command message to someone who has not opted in. Check-in messages to contacts are described in [Arrival watch on WhatsApp](#arrival-watch-on-whatsapp), and SOS and contact replies in [Contact replies](#contact-replies).

## Email kinds

| Function | Recipient |
| --- | --- |
| `sendVerificationEmail` | The new user |
| `sendPasswordResetEmail` | The user |
| `sendCheckinExpiredAlert` | Emergency contact |
| `sendEmergencySOSEmail` | Emergency contact |
| `sendCheckinLiveEmail` | Contact, when a check-in starts a live share |
| `sendLiveShareInviteEmail` | An invited address. Copy differs when that address has an account |

Sender name is SafeRoute. The from-address is `BREVO_SENDER_EMAIL`, which must be a verified Brevo sender.
