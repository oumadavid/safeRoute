# Security

This page describes the controls that exist in the code. It is not a penetration test.

## Authentication

```mermaid
sequenceDiagram
  participant User
  participant API
  participant Mail
  participant Mongo

  User->>API: POST /api/auth/register
  API->>Mongo: Store bcrypt password and hashed verification token
  API->>Mail: Verification link with the raw token
  User->>API: GET /api/auth/verify-email/:token
  API->>Mongo: Set emailVerified
  User->>API: POST /api/auth/login
  API->>Mongo: Store hashed refresh token
  API-->>User: Access JWT and raw refresh token
  User->>API: Bearer access token on later calls
```

- Passwords are hashed with bcrypt cost 12. The API rejects common passwords and requires 12 characters with mixed case, a digit, and a symbol.
- The last five password hashes cannot be reused.
- Email and reset tokens are stored as SHA-256 hashes. The raw token is only in the link.
- Access tokens are JWTs signed with `JWT_SECRET`, payload `{ id }`, default expiry 15 days.
- Refresh tokens are random 32-byte values. The database stores the hash. Refresh rotates that hash.
- Five failed logins set `lockUntil` 15 minutes ahead. An expired lock resets the counter. Failed attempts also sleep briefly, up to 3 seconds, before the response.
- `protect` refuses missing, invalid, or expired tokens, unknown users, and unverified email.
- Logout clears the refresh hash. It does not revoke access tokens already issued. They remain valid until they expire.

The browser keeps the access token in `localStorage` and in a cookie that JavaScript can read. The refresh token is in `localStorage`. A script that runs in the origin can read both. The cookie is `SameSite=Lax` and `Secure` on HTTPS. It is not `HttpOnly`.

## Authorisation

- Most product routes require a verified user.
- Admin routes require `role === "admin"` as well. The admin UI path is obscured (`/sys-admin-x9k2`). Obscurity is not the control. The API check is the control.
- Contact, check-in, route, and live-share mutations are scoped to the caller's id.
- The public live page reveals a display name, destination text, and location trail to anyone who has the token. Tokens are 24 random bytes. Treat a leaked link as a leaked location until the session is stopped or expired.

## Transport and headers

- Helmet is enabled with its defaults.
- CORS allows `CLIENT_URL`, `http://localhost:8080`, and `http://127.0.0.1:8080`, with credentials.
- The API trusts one proxy hop so client IPs behind Render or a similar host are the real addresses for rate limits.
- JSON bodies are capped at 1 MB.

## Rate limits

Auth routes have their own limits (login 10/15 min, register 5/hour, password reset 3/hour). The rest of the API allows 400 requests per 15 minutes per IP, with tighter caps on live location and route calculation. See [API](api.md).

## Uploads

Incident images must use `.png`, `.jpg`, `.jpeg`, or `.gif`, at most 5 MB, at most five files. They are written under `backend/uploads` with the original filename appended to a timestamp, and served from `/uploads` without an extra auth check. Anyone who can guess or obtain the filename can fetch the file. The app upload checks only the file extension.

Photos and voice notes sent with a WhatsApp report are handled separately:

- **Type by content.** The type is read from the file's first bytes (JPEG, PNG, GIF, Ogg), never its name or the sender's claim; a renamed file is refused. Photos are capped at 5 MB; voice notes at 10 MB and 5 minutes (read from the file).
- **Only the providers' hosts.** Files are downloaded only from Twilio's media URLs (with the Account SID and Auth Token) or Meta's media hosts (with the access token), so a crafted URL cannot make the server fetch anything else.
- **Storage and access.** They are stored in MongoDB GridFS, not on disk, with a 400 MB total cap, and served only by `/api/media/<publicId>` (an unguessable id): voice notes to admins only, photos to admins only until an admin verifies the report.
- **Verification.** A reporter can no longer verify their own report (`PUT /api/incidents/:id` used to accept `isVerified`).
- **Transcription.** When `TRANSCRIPTION_PROVIDER=openai`, voice notes are sent to OpenAI to be transcribed. Students are told once, with their first voice note, and the opt-in terms say so. With the default `none`, nothing leaves the server. Voice notes are deleted after `AUDIO_RETENTION_DAYS` (default 30); the transcript stays.
- **Cancelled reports** leave only a tombstone: the WhatsApp identity and the two times.

## Data shown to contacts

SMS and email include the student's name and a location label or map link. That is intentional. Do not add message content that the contact was not meant to see, such as another student's incident report.

## Secrets

Environment variables hold `JWT_SECRET`, database credentials, Brevo, Africa's Talking, VAPID keys, the Meta WhatsApp token, phone number id, app secret, and verify token, and the Twilio Account SID and Auth Token. `backend/.env` and `frontend/.env` are ignored by git and are not tracked. `backend/.env` was tracked until it was removed from the index, so its earlier versions remain in git history: any value that was in it then must be rotated. Variable names, with placeholder values, are in `backend/.env.example`. The VAPID public key is returned by the API on purpose. The private key and the WhatsApp secrets must stay on the server. `GET /api/whatsapp/health` reports whether WhatsApp is configured and the sandbox display number. It does not return tokens.

## Gaps to treat as future work

These are recorded so they are not mistaken for protections that already exist.

- No server-side audit log. Admin "logs" are recent incidents.
- Access tokens cannot be revoked before expiry.
- App-uploaded files are on local disk, typed only by extension, and world-readable by URL. WhatsApp report media is in GridFS with access rules (see Uploads).
- `GET /api/incidents` shows every signed-in user the reporter's username, first name and last name, for app and WhatsApp reports alike, and does not apply the `anonymousIncidentReports` setting.
- The admin "Resolve" action on incidents sends `status`, which the `Incident` model has no field for, so it is not saved.
- Two API processes both run the check-in watcher. Each check-in is claimed atomically before alerts are sent, so they no longer double-send, but there is no single-worker lock yet.
- Premium does not prove payment.
- The WhatsApp profile name is shown to the student who invited a contact. It is whatever the contact set in WhatsApp and is not verified.
- A person who changes their phone number gets a new BSUID from WhatsApp and must link again; until then the old link stays on the old identity.

## WhatsApp

- Both webhooks reject unsigned requests: Meta with `X-Hub-Signature-256` (HMAC-SHA256, app secret), Twilio with `X-Twilio-Signature` (HMAC-SHA1, Auth Token, over the public URL from `TWILIO_WEBHOOK_URL`). Only the webhook of the selected provider is open.
- A contact can answer only an alert they actually received on WhatsApp, for a check-in or SOS that is still open. Someone else's contact, a stranger, or a contact whose alert was refused or failed cannot. Numbered answers (`REACHED 2`) refer to a stored list that expires after 10 minutes, so a new alert cannot shift the numbers.
- A contact can never close an SOS. Only the student (`CLOSE SOS` from their own linked WhatsApp, or the web) or an admin (`POST /api/admin/emergencies/:id/close`, behind `protect` + `isAdmin`) can. The admin SOS list is behind the same guard.
- `SECURITY` never sends a placeholder phone number: without `CAMPUS_SECURITY_PHONE` it gives 999 and 112.
- Only a saved contact whose WhatsApp is linked and opted in can start a welfare check. Everyone else gets the same refusal, which does not say whether the student exists, and nothing reaches the student. The requester never learns the student's WhatsApp status: they are told the same thing whether the student was asked on WhatsApp or only in the app. A student who switched checks off is reported only as "not available".
- Welfare checks are limited (one waiting per student, 3 per contact per student per hour, 6 per student per hour; `config/welfareCheck.js`), so one contact cannot flood a student.
- Only the student answers a welfare check (from their linked WhatsApp or the app); a contact's `REACHED` never does. `SAFE` never closes an SOS. `NEED HELP` opens at most one SOS (a short per-user lock) and never invents a location. The welfare routes act only on the caller's own checks, and the admin list is behind `protect` + `isAdmin`.
- Messages to other contacts after a `REACHED` are attributed to the contact who said it and never state that the student is safe.
- Opt-in is enforced in the outbound service: no message to someone who has not opted in except a reply to their own command, nothing to an opted-out person except the STOP confirmation, no free-form message outside the 24-hour window. Every opt-in and opt-out is stored with time, source and wording.
- Linking uses one-time 8-character codes (about 40 bits), stored only as SHA-256, valid 15 minutes for a user and 7 days for a contact invite, single use. A used code is kept so it can never match again.
- Failed `LINK` attempts are limited to 5 per 15 minutes per BSUID, per phone and per sending address, and 100 per 15 minutes overall. Every refusal, including a rate-limited one, gets the same reply, so a sender cannot tell a wrong code from a used one or a lockout. Issuing codes is limited to 10 an hour per user.
- A contact link is dropped when the student unlinks it or changes the contact's phone; deleting the contact revokes its invite.
