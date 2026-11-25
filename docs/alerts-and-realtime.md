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

Every 60 seconds the API process:

1. Finds active check-ins whose `endTime` is within the next 10 minutes and whose `reminderSent` is not true. Marks them reminded. Notifies the student (`checkin_reminder`, link `/safe-checkin`).
2. Finds active check-ins with `endTime` in the past. Marks them `expired`. Stops a live share linked by check-in id. Notifies the student (`checkin_expired`). For each populated contact, sends SMS and email when that field is present.
3. Expires live shares whose `expiresAt` has passed.

Contacts are not Socket.IO users. They only get SMS and email.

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

## WhatsApp

Separate from SMS, which stays on Africa's Talking. `WHATSAPP_PROVIDER` picks `meta` (default) or `twilio`. The selected provider's webhook (`POST /api/whatsapp/webhook` for Meta, `POST /api/whatsapp/twilio/webhook` for Twilio) accepts a signed request, stores one inbound `WhatsAppMessage` and a `pending` outbound row, and answers. The reply to the person's command (`LINK`, `START`, `STOP`, `HELP`) is then sent in the background through the same provider; a failed send marks the row `failed` and is logged with the provider's error. It does not start a check-in or an SOS.

Users and contacts can link and opt in (see [API](api.md#whatsapp-commands)), and the outbound service refuses any non-command message to someone who has not opted in. **No safety alert goes out on WhatsApp yet.** SOS and missed check-ins still reach contacts by SMS and email, exactly as above, whether or not the contact is linked on WhatsApp. When WhatsApp alerts arrive (Sprint 3 onward), they are sent only to linked, opted-in contacts (`contactChannels`), and SMS and email stay the fallback.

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
