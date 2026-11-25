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
| `notificationSettings` | Master switches for email, SMS, and push, plus per-type switches |
| `appSettings` | Theme, distance unit, route priority, location sharing, route history, anonymous reports, analytics consent |
| `lastKnownLocation` | GeoJSON point, 2dsphere index. Cleared when coordinates are missing |
| `savedLocations` | Embedded list of name, address, lat, lng |
| `emergencyContacts`, `preferences.emergencyContacts` | Embedded copies. The live contact book is the `Contact` collection |

## Contact

Up to five per user. Phone is required and normalised toward Kenya E.164 on write. Email and relationship are optional. Check-in expiry and SOS read this collection.

## Checkin

| Field | Notes |
| --- | --- |
| `locationString` | Display label. The API returns this as `location` |
| `location` | Optional GeoJSON point |
| `duration` | Minutes requested |
| `startTime`, `endTime` | Expiry is `endTime <= now` while `status` is `active` |
| `status` | `active`, `completed`, `expired` |
| `contactsNotified` | Contact ids alerted if it expires |
| `reminderSent` | Set when the 10-minute warning has been sent |

Indexes: 2dsphere on `location` (sparse), and `{ status, endTime, reminderSent }` for the watcher.

## Incident

A campus report, separate from an SOS.

Types: `suspicious_activity`, `unauthorized_access`, `vandalism`, `medical_emergency`, `fire_hazard`, `theft`, `other`.

Severity: `low`, `medium`, `high`, `critical` (default `medium`).

`images` holds file paths. `isVerified` defaults to false and reduces the route-score penalty until an admin verifies it. There is no status field such as resolved on this model. Admin updates write through `PUT /api/admin/incidents/:id`.

## EmergencyIncident

An SOS.

| Field | Notes |
| --- | --- |
| `status` | `active`, `resolved`, `cancelled` |
| `location` | Optional GeoJSON. SOS is allowed without a pin |
| `emergencyContacts` | Contact ids |
| `locationDescription`, `additionalInfo` | Free text |
| `notificationsSent` | Flags for sms, email, and push |
| `respondedBy` | Reserved for a responder id, time, and role. The app does not fill this today |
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

Types: `incident_alert`, `incident_nearby`, `incident_resolved`, `live_share`, `checkin_expired`, `checkin_reminder`, `premium_offer`, `system`, `other`.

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

`push: false` skips web push and still writes the inbox row. There is no WhatsApp preference yet.

## WhatsAppMessage

A row per provider message. Inbound and outbound are separate documents. Nothing here links to `User` until a later sprint.

| Field | Meaning |
| --- | --- |
| `direction` | `inbound` or `outbound` |
| `phone` | The sender's WhatsApp identity without the `whatsapp:` prefix. A phone number is E.164 digits with no `+`, for both providers (`254712345678`; Twilio's `whatsapp:+254712345678` is stored the same way). A Twilio business-scoped user id (BSUID), which WhatsApp users with a username can arrive with instead of a phone number, is stored as sent (`KE.3690423947798358`) and replied to at `whatsapp:KE.3690423947798358`. Its digits are not a phone number. A `From` that is neither is not stored |
| `providerId` | The provider's message id: a Meta `wamid` or a Twilio `MessageSid` (`SM…`). Unique when present. Missing on an outbound row that failed before the provider returned an id |
| `replyToProviderId` | On the outbound acknowledgement, the inbound id it answers. At most one outbound row per inbound id |
| `bodySummary` | Text, clipped to 400 characters, or a placeholder such as `[image]` |
| `status` | Inbound: `received`. Outbound: `pending` → `sent` → `delivered` → `read`, or `failed` |
| `error` | Short failure text. For a rejected Meta send it carries Meta's message, code, subcode, details, and `fbtrace_id`; for Twilio, the message, code, and `more_info` link, or the status callback's `ErrorCode`. Never a token |
| `providerTimestamp` | Time the provider put on the event. Meta only; Twilio webhooks carry no event time |
| `createdAt`, `updatedAt` | When SafeRoute wrote the row |

Outbound status only moves forward. A Meta or Twilio status callback replaces a status ranked below it (`pending` < `sent` < `delivered` < `read`), so a late `sent` does not overwrite `delivered`. `failed` always applies, and once a row is `failed` no later success status replaces it. Unknown status values are logged and ignored. The rule is part of the update filter, so callbacks that race cannot move a row back. Twilio says its callbacks can arrive out of order; this rule covers that. Twilio's `undelivered` and `canceled` are stored as `failed`, and its pre-send states (`queued`, `accepted`, `scheduled`, `sending`) are not stored.

The outbound row is written as `pending` before the webhook answers, and the send happens afterwards. A send that the provider rejects is marked `failed` and is not retried. If the API process stops between the claim and the send, the row stays `pending` and is not retried either.
