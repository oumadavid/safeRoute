# Data model

MongoDB via Mongoose. Coordinates on GeoJSON fields are `[longitude, latitude]`. Live-share trail points are `{ lat, lng, at }` and are not GeoJSON.

## Relationships

```mermaid
erDiagram
  User ||--o{ Contact : saves
  User ||--o{ Checkin : starts
  User ||--o{ Incident : reports
  User ||--o{ EmergencyIncident : triggers
  User ||--o{ Route : saves
  User ||--o{ LiveShare : shares
  User ||--o| PushSubscription : registers
  User ||--o{ Notification : receives
  User ||--o{ SupportTicket : opens
  Checkin }o--o{ Contact : alerts
  EmergencyIncident }o--o{ Contact : alerts
  LiveShare }o--o| Checkin : mayLink
  LiveShare }o--o| EmergencyIncident : mayLink
  LiveShare }o--o{ User : invites
  User |o--o| WhatsAppIdentity : links
  Contact }o--o| WhatsAppIdentity : linksAs
  WhatsAppIdentity ||--o{ WhatsAppMessage : sendsAndReceives
  User ||--o{ WhatsAppLinkCode : issues
  Contact ||--o{ ContactResponse : replies
  EmergencyIncident ||--o{ SosNotification : alerts
  Contact ||--o{ WelfareCheck : requests
  User ||--o{ WelfareCheck : isCheckedOn
  WelfareCheck ||--o{ WelfareNotification : alerts

  User {
    string username
    string email
    string role
    boolean emailVerified
    boolean isPremium
  }
  Contact {
    string userId
    string name
    string phone
    string email
  }
  Checkin {
    string userId
    string status
    date endTime
  }
  Incident {
    string type
    string severity
    boolean isVerified
  }
  LiveShare {
    string token
    string kind
    string status
  }
```

`Contact.userId` and `Checkin.userId` are strings. Other user references are ObjectIds. Queries must use the same type the writer used.

## User

Account, preferences, and a last-known point.

| Field | Notes |
| --- | --- |
| `username`, `email` | Unique. Email is stored lowercase |
| `password` | Bcrypt, cost 12. Minimum length in validation is 12, not the schema floor of 6 |
| `role` | `user` or `admin` |
| `emailVerified`, verification token fields | Unverified users are rejected by `protect` |
| `loginAttempts`, `lockUntil` | Five failures lock the account for 15 minutes |
| `passwordHistory` | Last five hashes, checked on change and reset |
| `refreshTokenHash`, `refreshTokenExpires` | Only the hash is stored. Default refresh life is 90 days |
| `isPremium`, `premiumExpiry` | Set by the premium routes. No payment record |
| `notificationSettings` | Master switches for email, SMS, push and WhatsApp, plus per-type switches. `whatsapp` defaults to `false` and follows the linked `WhatsAppIdentity` opt-in (STOP/START on WhatsApp or the app toggle) |
| `appSettings` | Theme, distance unit, route priority, location sharing, route history, anonymous reports, analytics consent |
| `lastKnownLocation` | GeoJSON point, 2dsphere index. Cleared when coordinates are missing |
| `savedLocations` | Embedded list of name, address, lat, lng |
| `emergencyContacts`, `preferences.emergencyContacts` | Embedded copies. The live contact book is the `Contact` collection |

## Contact

Up to five per user. Phone is required and normalised toward Kenya E.164 on write. Email and relationship are optional. Check-in expiry and SOS read this collection.

| Field | Notes |
| --- | --- |
| `whatsAppIdentityId` | The `WhatsAppIdentity` that linked by sending this contact's invite code. Removed when the student unlinks it or changes the contact's phone |
| `whatsAppLinkedAt` | When it linked |

A contact is not messaged on WhatsApp unless it is linked and that identity is opted in (`contactChannels` in `services/whatsappContacts.js`). Check-in messages to contacts on WhatsApp are recorded in `CheckinNotification`; SMS and email are unchanged.

## Checkin

| Field | Notes |
| --- | --- |
| `locationString` | Display label. The API returns this as `location` |
| `location` | Optional GeoJSON point |
| `duration` | Minutes requested |
| `startTime`, `endTime` | Expiry is `endTime <= now` while `status` is `active` |
| `status` | `active`, `completed`, `expired` |
| `contactsNotified` | Contact ids alerted if it expires |
| `reminderSent` | Set when the 10-minute warning has been sent. Cleared by an extend |
| `expiredAt` | When the watcher claimed it as expired and alerted the contacts. A completion within 24 hours of this is a late arrival |
| `source` | `web` or `whatsapp` (started with `WALK`) |
| `destination` | Where a `WALK` said the student was going |
| `endReason` | On a completed check-in: `arrived`, `arrived_late`, `cancelled`, or `replaced` (a new check-in started) |
| `latestResponse` | The latest contact reply to the missed check-in alert: `{ contactId, contactName, response, at }` |
| `handledAt`, `handledByContactId`, `handledByName` | Set once, atomically, by the first contact who replies `REACHED`. Handled is not resolved: the check-in still ends only when the student arrives |
| `sourceMessageId` | The WhatsApp message that started it. Unique, so a retried webhook does not start a second check-in |

## CheckinNotification

One WhatsApp message about a check-in to one contact. Unique on `(checkinId, contactId, event)`, claimed as `pending` before the send, so retries, overlapping watcher runs and a second API instance cannot send it twice. SMS and email are not recorded here.

| Field | Meaning |
| --- | --- |
| `checkinId`, `contactId`, `userId` | Which check-in, contact and student |
| `event` | `started`, `arrived`, `arrived_late`, `cancelled`, `not_arrived`, `contact_reached` |
| `status` | `pending` → `sent` → `delivered` → `read`, or `failed` / `refused`. Provider status callbacks move it forward only, and a later `failed`/`undelivered` is recorded |
| `reason` | Why it was refused or failed: `not_linked`, `not_opted_in`, `opted_out`, `outside_window`, `template_not_configured`, `interrupted` (still `pending` 10 minutes after the claim; not re-sent), or the provider error |
| `identityId`, `messageRowId`, `providerId` | The contact's WhatsApp identity and the `WhatsAppMessage` that carried it |

Indexes: 2dsphere on `location` (sparse), and `{ status, endTime, reminderSent }` for the watcher.

## Incident

A campus report, separate from an SOS.

Types: `suspicious_activity`, `unauthorized_access`, `vandalism`, `medical_emergency`, `fire_hazard`, `theft`, `other`.

Severity: `low`, `medium`, `high`, `critical` (default `medium`).

`images` holds file paths. `isVerified` defaults to false and reduces the route-score penalty until an admin verifies it (`PUT /api/admin/incidents/:id` with `isVerified`; the reporter cannot). There is no status field such as resolved on this model.

Reports from WhatsApp (Sprint 6) add: `source` (`app` default, or `whatsapp`), `locationSource` (`whatsapp_pin`, `live_share`, `app_ping`, `none`), `descriptionSource` (`text`, `voice`, `none`), `attachUntil` (10 minutes), `cancelUntil` (5 minutes), `nearbyNotifiedAt`, `transcriptStatus`, `transcriptRev`, and the private fields (never returned unless asked for) `transcript` (up to 5,000 characters, machine-generated, unverified), `reporterIdentityId`, `reportMessageId` (unique, so a retried webhook creates one report) and `media`. `location` is required only for app reports. Each `media` item has `kind` (`image` or `audio`), `sourceKey` (provider message id and index, claimed once), `status` (`processing`, `stored`, `deleted`), `publicId` (the unguessable id in `/api/media/<publicId>`), `fileId` (GridFS), `contentType`, `size`, `durationSec`, the voice note's own `transcriptStatus` / `transcript`, `storedAt`, and `deletedAt` / `deletedReason` (`retention`). A WhatsApp report's photos are copied into `images` only while it is verified.

The files themselves are in the GridFS bucket `incidentMedia` (`incidentMedia.files`, `incidentMedia.chunks`).

## ReportTombstone

What is left of a WhatsApp report the student cancelled: `reporterIdentityId`, `reportedAt`, `cancelledAt`, `cancelled: true`. Nothing else is kept. Tombstones count towards the 5-reports-per-hour limit.

## SosNotification

Same as `CheckinNotification`, for an SOS: unique on `(incidentId, contactId, event)` with `event` `sos`, `contact_reached` or `safe`. Its own collection so a second SOS to the same contact is never mistaken for a duplicate.

## ContactResponse

Every reply a contact sent to an alert they received: `targetType` (`checkin`, `sos` or `welfare`), `targetId`, `userId` (the student), `contactId`, `contactName`, `identityId`, `response` (`on_my_way`, `reached`, `call_security`), `at`. Unique on the provider `messageId`, so a retried webhook records it once. A second `REACHED` that changed nothing is still recorded here.

## WhatsAppReplyChoice

The numbered list a contact was shown when they had more than one open alert: one per identity, `options` (`targetType`, `targetId`, `contactId`, `userId`, `label`), `expiresAt` 10 minutes later (TTL). `REACHED 2` is read from this list, never from a fresh ordering.

## WelfareCheck

A contact asked SafeRoute to check on a student (Sprint 5): `userId` (the student), `requesterContactId`, `requesterName`, `requesterIdentityId`, `requestMessageId` (unique, so a retried webhook starts one check), `expiresAt`, `status`, `answer` (`safe`, `need_help`, `call_me`), `answeredAt`, `answeredVia` (`whatsapp` or `app`), `sosIncidentId` (for `need_help`), `question` (`status`, `reason`: how the WhatsApp question went; never shown to the requester), `escalatedAt`, `escalatedContactIds`, `respondedBy` (contact replies), and `contactReachedAt` / `contactReachedByContactId` / `contactReachedByName`.

`status` moves only forward, one atomic update per step: `pending → answered`, `pending → escalated`, `escalated → answered_late`. A partial unique index allows one `pending` check per student.

## WelfareNotification

Same as `CheckinNotification`, for a welfare check: unique on `(welfareCheckId, contactId, event)` with `event` `welfare_answer`, `welfare_no_reply`, `welfare_escalation`, `welfare_late_answer` or `contact_reached`.

## WelfareChoice

The numbered list a contact of several students was shown after `CHECK`: one per identity, `options` (`contactId`, `userId`, `label`), `expiresAt` 10 minutes later (TTL). Separate from `WhatsAppReplyChoice`, so a `CHECK` list never replaces a `REACHED` list.

## EmergencyIncident

An SOS.

| Field | Notes |
| --- | --- |
| `status` | `active`, `resolved`, `cancelled` |
| `location` | Optional GeoJSON. SOS is allowed without a pin |
| `emergencyContacts` | Contact ids |
| `locationDescription`, `additionalInfo` | Free text |
| `notificationsSent` | Flags for sms, email, and push |
| `respondedBy` | Responses, oldest first. A contact's WhatsApp reply adds `{ contactId, contactName, response: on_my_way / reached / call_security, respondedAt, role: contact }`. The original `responderId` (a user) is still unused |
| `contactReachedAt`, `contactReachedByContactId`, `contactReachedByName` | Set once, by the first contact who replies `REACHED`. Does **not** change `status` |
| `resolvedBy`, `resolvedByAdminId` | Who closed it: `student` (`CLOSE SOS` or the web) or `admin` |
| `audioRecording`, `photos` | Present on the schema. Audio is unused |

## LiveShare

A public token (24 random bytes, base64url) maps to one session.

| Field | Notes |
| --- | --- |
| `kind` | `sos` (45 min default), `checkin` (30), `walk` (30) |
| `status` | `active`, `stopped`, `expired` |
| `includeLocation` | When false, the public payload omits the point and the trail |
| `lastLocation` | Latest ping, plus accuracy |
| `trail` | Capped at 40 points. A ping closer than 12 metres to the previous point does not extend the trail |
| `invitedUserIds`, `invitedEmails`, `contactIds` | Who was told. Invite cap is 8 |
| `checkinId`, `incidentId` | Optional links back to a check-in or SOS |

The public payload is the sharer's display name, kind, status, expiry, destination, location, and trail. It does not include the owner's user id.

## Route

A saved trip: name, optional destination name, start and end GeoJSON points, waypoints, optional LineString geometry, distance in metres, estimated time in seconds, `safetyScore` 0–100, and `isPublic` (default false).

## Location

Campus directory used by search, not the user's saved places.

Types include `university`, `hospital`, `market`, `transport`, `police`, `residential`, and others. `source` is `seeded`, `user_destination`, or `admin_added`. `visitCount` increments when a search result is logged.

## Notification

Inbox row. `userId` may be null for a broadcast-style row, but the current notify path sets a user id. `readBy` and `deletedBy` support shared rows; personal rows use `isRead` and deletion.

Types: `incident_alert`, `incident_nearby`, `incident_resolved`, `live_share`, `checkin_expired`, `checkin_reminder`, `contact_reply` (a contact answered an alert, an SOS was closed by an admin, or, for admins, a security request; not behind any switch), `welfare_check` (someone is checking on the student, or their contacts were told they did not answer; for admins, a check with no reply; not behind any switch), `premium_offer`, `system`, `other`.

## PushSubscription

One document per user. `subscription` is the browser PushSubscription JSON.

## SupportTicket

`subject` (120), `message` (2000), `status` `open` or `closed`. Creation is the only route. Nothing closes a ticket.

## Notification preference map

`notificationService` drops a notification when the matching switch is off, unless `force` is set (admin broadcast uses force).

| Notification type | Preference key |
| --- | --- |
| `incident_alert`, `incident_nearby`, `incident_resolved` | `incidentNearby` |
| `live_share` | `liveShare` |
| `checkin_expired` | `checkinExpired` |
| `checkin_reminder` | `checkinReminder` |

`push: false` skips web push and still writes the inbox row. `whatsapp` is consent, not a per-type switch: it mirrors the opt-in on the user's linked `WhatsAppIdentity`, and no notification is sent on WhatsApp yet.

## WhatsAppMessage

A row per provider message. Inbound and outbound are separate documents. Nothing here links to `User` until a later sprint.

| Field | Meaning |
| --- | --- |
| `direction` | `inbound` or `outbound` |
| `phone` | The sender's WhatsApp identity without the `whatsapp:` prefix. A phone number is E.164 digits with no `+`, for both providers (`254712345678`; Twilio's `whatsapp:+254712345678` is stored the same way). A Twilio business-scoped user id (BSUID), which WhatsApp users with a username can arrive with instead of a phone number, is stored as sent (`KE.3690423947798358`) and replied to at `whatsapp:KE.3690423947798358`. Its digits are not a phone number. A `From` that is neither is not stored |
| `providerId` | The provider's message id: a Meta `wamid` or a Twilio `MessageSid` (`SM…`). Unique when present. Missing on an outbound row that failed before the provider returned an id |
| `replyToProviderId` | On the outbound acknowledgement, the inbound id it answers. At most one outbound row per inbound id |
| `bodySummary` | Text, clipped to 400 characters, or a placeholder such as `[image]` |
| `status` | Inbound: `received`. Outbound: `pending` → `sent` → `delivered` → `read`, or `failed`, or `refused` when the outbound rules stopped it (the reason is in `error`) |
| `identityId` | The `WhatsAppIdentity` the message came from or went to |
| `kind` | Outbound only: `command_reply`, `stop_confirmation`, `message` or `template` |
| `error` | Short failure text. For a rejected Meta send it carries Meta's message, code, subcode, details, and `fbtrace_id`; for Twilio, the message, code, and `more_info` link, or the status callback's `ErrorCode`. Never a token |
| `providerTimestamp` | Time the provider put on the event. Meta only; Twilio webhooks carry no event time |
| `createdAt`, `updatedAt` | When SafeRoute wrote the row |

Outbound status only moves forward. A Meta or Twilio status callback replaces a status ranked below it (`pending` < `sent` < `delivered` < `read`), so a late `sent` does not overwrite `delivered`. `failed` always applies, and once a row is `failed` no later success status replaces it. Unknown status values are logged and ignored. The rule is part of the update filter, so callbacks that race cannot move a row back. Twilio says its callbacks can arrive out of order; this rule covers that. Twilio's `undelivered` and `canceled` are stored as `failed`, and its pre-send states (`queued`, `accepted`, `scheduled`, `sending`) are not stored.

The outbound row is written as `pending` before the webhook answers, and the send happens afterwards. A send that the provider rejects is marked `failed` and is not retried. If the API process stops between the claim and the send, the row stays `pending` and is not retried either.

## WhatsAppIdentity

One WhatsApp person, whichever provider they wrote through. Twilio sends a business-scoped user id (BSUID) in `ExternalUserId` on every message and the phone number only when WhatsApp shares it, so the BSUID is the main key. Meta identities are keyed on the phone.

| Field | Meaning |
| --- | --- |
| `provider` | `meta` or `twilio` |
| `bsuid` | e.g. `KE.3690423947798358`. Unique when present |
| `phone` | E.164 digits without `+`. Unique when present. Added when it first appears, unless another identity already holds it |
| `profileName` | The WhatsApp profile name. Shown to a student as the name a contact linked as. Informational only |
| `lastInboundAt` | Last message from this person. Opens the 24-hour window for free-form replies |
| `optIn` | `{ status: none / opted_in / opted_out, at, source: whatsapp / app, wording, wordingVersion }`. What the outbound rules check |
| `consentLog` | Append-only `{ action: opt_in / opt_out, at, source, wording, wordingVersion, messageId }` for every change. `messageId` makes a retried webhook apply once |
| `userId` | The SafeRoute user who linked this WhatsApp. Unique: one WhatsApp per user and one user per WhatsApp |

If someone changes their phone number, WhatsApp gives them a new BSUID. That arrives as a new identity, and they have to link again.

### Outbound rules

Enforced in `services/whatsappOutbound.js`, not by callers. A refused send is stored as a `refused` `WhatsAppMessage` with the reason and is not sent.

| Kind | Needs opt-in | Needs the 24-hour window | To an opted-out person |
| --- | --- | --- | --- |
| `command_reply` (answer to the person's own command) | No | Yes | Refused |
| `stop_confirmation` | No | Yes | Sent (the only message they get) |
| `message` (any other free-form) | Yes | Yes | Refused |
| `template` (safety template) | Yes | No | Refused |

Safety templates (`missed_checkin`, `sos`, `arrival`, `walk_started`, `arrived_late`, `walk_cancelled`, `contact_reached`, `sos_safe`, `welfare_question`, `welfare_answer`, `welfare_no_reply`, `welfare_escalation`) are also refused until an approved Twilio Content SID or Meta template name is configured (`services/whatsappTemplates.js`).

## WhatsAppLinkCode

A one-time `LINK` code. Only a SHA-256 of the code is stored.

| Field | Meaning |
| --- | --- |
| `codeHash` | SHA-256 of the 8-character code. Unique |
| `purpose` | `user` (15 minutes) or `contact` (7 days) |
| `userId`, `contactId` | Who asked for it, and which contact it invites |
| `state` | `open`, `used` or `revoked`. Issuing a new code revokes the previous open one for the same user or contact; unlinking or deleting a contact, or changing its phone, revokes its open invite |
| `expiresAt` | Open codes are deleted after this by a TTL index. Used and revoked codes are kept, so a code that was ever used can never match again |
| `usedAt`, `usedByIdentityId`, `usedByMessageId` | Who used it, and in which provider message (a retried webhook gets the same result) |

## WhatsAppLinkAttempt

One failed `LINK` attempt, keyed `bsuid:…`, `phone:…`, `from:…` or `global`. Five failures per key in 15 minutes (100 for `global`) refuse further attempts with the same generic reply. Rows expire after an hour. Kept in MongoDB so the limit holds across API instances.
