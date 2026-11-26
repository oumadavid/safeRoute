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

Nearby incident alerts use users whose `lastKnownLocation` is within about 3 km and was updated in the last 24 hours, capped at 200 people. For a report sent on WhatsApp they go out only after its 5-minute cancel window (the watcher claims each report once) and only when it has a location. The home map posts that location with `POST /api/user/location` while sharing is enabled.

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
- **REACHED on an SOS** records *contact reached* (visible to the student and admins, both notified). It does **not** resolve the SOS: it stays open until the student closes it (`CLOSE SOS` on WhatsApp, or the "I'm safe" button) or an admin closes it. Since Sprint 5, `SAFE` answers a welfare check and never closes an SOS.
- **REACHED** also tells the other contacts, once, "<name> says they have reached <student>". The wording is attributed to the contact and never says the student is safe.
- **SECURITY** sends the contact `CAMPUS_SECURITY_PHONE`. If it is not set, the reply says the campus number is not set up and gives Kenya's national emergency numbers, 999 and 112; SafeRoute never sends a made-up number. Admins are notified.
- **The student** gets an inbox notification for every reply (`contact_reply`, always on: there is no switch for it) and, inside their 24-hour window, a WhatsApp note.
- **Admins** get an inbox notification for `SECURITY` and for a contact reaching a student on SOS, and see everything in the admin "SOS & alerts" tab.

**Handled is not resolved.** Anything that escalates must check whether the check-in, SOS or welfare check is *resolved* (`isResolved` in `services/contactReplyEffects.js`: a check-in that is completed, an SOS that is resolved or cancelled, a welfare check the student answered), never whether a contact said they handled or reached it.

### Welfare check

A saved contact can ask SafeRoute to check on a student (Sprint 5). Settings are in `backend/config/welfareCheck.js`.

```mermaid
sequenceDiagram
  participant Contact
  participant Bot as SafeRoute
  participant Student
  participant Others as Other WhatsApp contacts

  Contact->>Bot: CHECK
  Bot->>Student: Are you safe? (app always, WhatsApp when allowed)
  Bot-->>Contact: We asked them
  alt SAFE or CALL ME in time
    Student->>Bot: SAFE / CALL ME
    Bot->>Contact: They say they are safe / call them
  else NEED HELP
    Student->>Bot: NEED HELP
    Note over Bot: The SOS path runs (unless an SOS is open)
    Bot->>Contact: They need help
  else No answer in 5 to 6 minutes
    Bot->>Contact: No reply
    Bot->>Others: No reply to the check
    Note over Bot: Admins and the student get an inbox note
  end
```

- **Who can start one.** Only someone whose WhatsApp is linked as one of that student's saved contacts and is opted in. A stranger, another student's contact, or a contact who is not opted in gets one refusal that never says which, and nothing reaches the student. A contact of several students names one (`CHECK ON Amina`) or picks from a numbered list stored for 10 minutes.
- **The student's switch.** "Let my contacts check on me" (`notificationSettings.welfareChecks`, on by default). When it is off the requester is told, neutrally, that checks are not available for this person.
- **Limits.** One waiting check per student (a unique index), 3 per contact per student per hour, 6 per student per hour from all contacts. Each refusal has its own reply, and nothing is sent to the student.
- **How the student is asked.** Always in the app (inbox and push, `welfare_check`, not behind a switch), and on WhatsApp when their WhatsApp is linked and opted in: free-form inside their 24-hour window, or the `welfare_question` template when one is configured. **This differs from the sprint file**, which says both numbers must be opted in: the student is asked in the app even when they are not opted in to WhatsApp, because otherwise a check on a student who has not joined WhatsApp, or whose window has closed, would ask nobody and only escalate. The requester is told the same thing either way and never learns the student's WhatsApp status.
- **Answers.** `SAFE`, `NEED HELP` or `CALL ME` on WhatsApp (they answer every open check) or the Dashboard card (the same three). `SAFE` passes the answer on and never closes an SOS: with one open the student is told to send `CLOSE SOS`. `CALL ME` asks the requester to call, with the student's phone number when it is saved. `NEED HELP` opens an SOS through the same path as the app's SOS button (SMS, email and WhatsApp to every contact), unless an SOS is already open; a short lock on the user makes two NEED HELPs at once open one SOS. Live share starts only from a recent location: the browser's in the app, or on WhatsApp an active live share or app location ping from the last 10 minutes. A location is never invented.
- **Timeout.** 5 minutes, checked by the check-in watcher every 60 seconds, so escalation happens 5 to 6 minutes after the check started. There is no automatic SOS on silence.
- **Answer and timeout cannot both win.** Each check moves by one atomic update: `pending → answered` (the answer) or `pending → escalated` (the watcher). If the watcher wins, the answer becomes `escalated → answered_late` and is passed to the requester and the contacts told about the missing answer (stored on the check in the same update as the escalation). Late answers are accepted for 24 hours.
- **Escalation.** The requester hears there was no reply; the student's other contacts linked on WhatsApp hear "<requester> checked on <student> and got no reply" (no SMS or email); admins and the student get an inbox note. Both messages accept `ON MY WAY`, `REACHED` and `SECURITY` (see [Contact replies](#contact-replies)). A `REACHED` is recorded as "contact reached" and never answers the check: only the student can.
- **History.** The student sees every check from the last 30 days (who asked, when, the outcome) on the Check-in page, whatever their switch. Admins see checks with no answer in time in the "SOS & alerts" tab.


### Incident reports from WhatsApp

A student whose WhatsApp is linked and opted in can report an incident from WhatsApp (Sprint 6). Settings are in `backend/config/incidentIntake.js`.

- **`REPORT <what happened>`** creates one unverified incident at once (`source: whatsapp`, severity medium). The first word can name the type (theft, stolen, fire, medical, injured, suspicious, vandalism, damage, break-in, access, trespass…), otherwise it is `other`; the full text is the description. At most 5 reports per hour, cancelled ones included. Contacts and strangers cannot report.
- **Location.** A location pin sent within 10 minutes; otherwise a live share or app location from the last 15 minutes; otherwise none. A report without a location is kept for admins ("no location") but is not on the map, not in route scores and never alerts anyone.
- **Photos and voice notes** sent within 10 minutes attach to the report; with no report open they are not stored. Each file is downloaded in the background from the provider (only Twilio's or Meta's own media hosts), and its type is read from its first bytes, never its name: photos must be JPEG, PNG or GIF, at most 5 MB, 5 per report; voice notes must be WhatsApp voice notes (Ogg), at most 10 MB and 5 minutes (read from the file), 3 per report. All report media together is capped at 400 MB (see [Development](development.md)). The student then gets one message saying what was added and what was refused, and why.
- **Transcripts.** Voice notes are transcribed by the provider in `TRANSCRIPTION_PROVIDER` (`none` by default; `openai`). The transcript (up to 5,000 characters) is labelled machine-generated and unverified; for a report without text its first 500 characters are the description. A failed or switched-off transcription keeps the audio and reads "Voice note: transcript unavailable." Quality for Swahili and Sheng has not been tested. The first voice note a student sends while a provider is configured gets a one-time notice that the audio goes to that provider; the opt-in terms say so too.
- **Retention.** Voice notes are deleted after `AUDIO_RETENTION_DAYS` (default 30) by the watcher; the transcript stays.
- **Who sees what.** Admins see everything in the Incidents tab and verify there. Photos are visible to admins only until the report is verified; voice notes are always admin-only. The reporter details shown are the same as for an app report.
- **Cancel.** `CANCEL REPORT` within 5 minutes deletes the report's text, media and transcript and keeps a tombstone (the WhatsApp identity, when it was reported, when it was cancelled) for abuse tracking.
- **Every confirmation** ends with "For an emergency, send SOS or call 999." `SOS` on WhatsApp opens an SOS (the same as `NEED HELP`).

## WhatsApp

Separate from SMS, which stays on Africa's Talking. `WHATSAPP_PROVIDER` picks `meta` (default) or `twilio`. The selected provider's webhook (`POST /api/whatsapp/webhook` for Meta, `POST /api/whatsapp/twilio/webhook` for Twilio) accepts a signed request, stores one inbound `WhatsAppMessage` and a `pending` outbound row, and answers. The reply to the person's command is then sent in the background through the same provider; a failed send marks the row `failed` and is logged with the provider's error. The commands are listed in [API](api.md#whatsapp-commands).

Users and contacts can link and opt in (see [API](api.md#whatsapp-commands)), and the outbound service refuses any non-command message to someone who has not opted in. Check-in messages to contacts are described in [Arrival watch on WhatsApp](#arrival-watch-on-whatsapp), SOS and contact replies in [Contact replies](#contact-replies), welfare checks in [Welfare check](#welfare-check), and incident reports in [Incident reports from WhatsApp](#incident-reports-from-whatsapp).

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
