# Development

Local development is two processes: the API on port 5000 and the Vite app on port 8080.

## Prerequisites

- Node.js (current LTS is enough)
- A MongoDB database and its connection string
- Optional: Brevo, Africa's Talking, and VAPID keys if you want real email, SMS, and push. Without them the API still boots. Email is printed to the log. SMS calls fail when a check-in expires or an SOS runs. Push subscription will not deliver.

## Install and run

```bash
cd backend
npm install
npm run dev
```

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:8080`.

## Backend environment

Create `backend/.env`. The API reads `MONGODB_URI`. The root README's older name `MONGO_URI` is not what `server.js` uses.

| Variable | Required | Purpose |
| --- | --- | --- |
| `PORT` | No | Defaults to `5000` |
| `MONGODB_URI` | Yes, for a working API | MongoDB connection string |
| `JWT_SECRET` | Yes, for auth | Signs access tokens |
| `JWT_EXPIRES_IN` | No | Access token life. Default `15d` |
| `JWT_REFRESH_EXPIRES_IN` | No | Refresh life, form `90d`. Default 90 days |
| `CLIENT_URL` | No | Allowed browser origin and the host used in email and live links. Default `https://safe-route-alpha.vercel.app` |
| `NODE_ENV` | No | When it is not `production` and `CLIENT_URL` is unset, live links use `http://localhost:8080` |
| `VAPID_PUBLIC_KEY` | For push | Web Push public key |
| `VAPID_PRIVATE_KEY` | For push | Web Push private key |
| `VAPID_SUBJECT` | No | `mailto:` contact. Default `mailto:contact@saferoute.com` |
| `BREVO_API_KEY` | For real email | Brevo REST key |
| `BREVO_SENDER_EMAIL` | For real email | Verified sender in Brevo |
| `AT_USERNAME` | For SMS | Africa's Talking username |
| `AT_API_KEY` | For SMS | Africa's Talking key |
| `AT_SENDER_ID` | No | Sender id, when the account has one |
| `OSRM_BASE_URL` | No | Default `https://router.project-osrm.org/route/v1` |
| `WHATSAPP_TOKEN` | For WhatsApp send | Meta Cloud API bearer token |
| `WHATSAPP_PHONE_NUMBER_ID` | For WhatsApp send | Phone number id used in the Graph API path |
| `WHATSAPP_APP_SECRET` | For the webhook | App secret that signs `X-Hub-Signature-256` |
| `WHATSAPP_VERIFY_TOKEN` | For the webhook | String you choose, then enter in the Meta callback setup |
| `WHATSAPP_SANDBOX_NUMBER` | No | Display number shown by `GET /api/whatsapp/health` |
| `WHATSAPP_GRAPH_VERSION` | No | Graph version. Default `v21.0` |
| `WHATSAPP_PROVIDER` | No | `meta` (default) or `twilio`. Picks who sends replies and which webhook is open |
| `TWILIO_ACCOUNT_SID` | When provider is `twilio` | Account SID (`AC…`) for the Messages API |
| `TWILIO_AUTH_TOKEN` | When provider is `twilio` | Primary Auth Token. Authenticates sends and is the key for `X-Twilio-Signature` |
| `TWILIO_WHATSAPP_FROM` | When provider is `twilio` | Sender, with or without `whatsapp:`. The shared Sandbox sender is `whatsapp:+14155238886` |
| `TWILIO_WEBHOOK_URL` | When provider is `twilio` | Public origin Twilio calls, no path, e.g. `https://<api-host>`. The signature is checked against this origin plus the request path, because behind Render's proxy the app cannot see the public URL itself |
| `TWILIO_CONTENT_SID_MISSED_CHECKIN`, `_SOS`, `_ARRIVAL`, `_WALK_STARTED`, `_ARRIVED_LATE`, `_WALK_CANCELLED`, `_CONTACT_REACHED`, `_SOS_SAFE`, `_WELFARE_QUESTION`, `_WELFARE_ANSWER`, `_WELFARE_NO_REPLY`, `_WELFARE_ESCALATION` | No | Approved Twilio Content template SIDs (`HX…`). A safety template is refused until its SID is set. Cannot be used on the Sandbox |
| `META_TEMPLATE_MISSED_CHECKIN`, `_SOS`, `_ARRIVAL`, `_WALK_STARTED`, `_ARRIVED_LATE`, `_WALK_CANCELLED`, `_CONTACT_REACHED`, `_SOS_SAFE`, `_WELFARE_QUESTION`, `_WELFARE_ANSWER`, `_WELFARE_NO_REPLY`, `_WELFARE_ESCALATION`, `META_TEMPLATE_LANGUAGE` | No | Approved Meta template names (and language, default `en`) when `WHATSAPP_PROVIDER=meta` |
| `TRANSCRIPTION_PROVIDER` | No | Speech-to-text for report voice notes: `none` (default; nothing is sent out, voice notes read "transcript unavailable") or `openai` |
| `OPENAI_API_KEY`, `OPENAI_TRANSCRIBE_MODEL` | With `openai` | The OpenAI key, and optionally the model (default `gpt-4o-mini-transcribe`; `whisper-1` also works) |
| `AUDIO_RETENTION_DAYS` | No | Days a report voice note is kept before the audio is deleted (the transcript stays). Default 30 |
| `CAMPUS_SECURITY_PHONE` | No | The campus security number sent to a contact who replies `SECURITY`. Leave empty until you have the real number: SafeRoute then replies that it is not set up and gives 999 and 112, never a made-up number |

The Meta callback URL is `https://<api-host>/api/whatsapp/webhook`. Use the same verify token in the Meta app and in `WHATSAPP_VERIFY_TOKEN`.

### Using the Twilio Sandbox

Use this when a Meta test number is not available. The Sandbox is for testing and demos only; Meta stays the production provider (see [CONTRIBUTING](../CONTRIBUTING.md)). Checked against Twilio's documentation on 2026-11-25.

**What works differently on the Sandbox (Sprint 2):**

- **A contact joins the Sandbox first, then links.** Every phone, student or contact, sends `join <your-sandbox-code>` to +1 415 523 8886 and waits for Twilio's confirmation. Only then does `LINK <code>` from the app (or from a contact invite) reach SafeRoute. A number that has not joined never reaches us and cannot be messaged (Twilio error 63015).
- **`JOIN` and `STOP` do not reach SafeRoute there.** The Sandbox itself acts on `join <word>` (switch sandbox) and `stop` (leave the Sandbox). Use `START` to opt in and `UNSUBSCRIBE` (or `OPT OUT`) to opt out. On a production sender, `JOIN` and `STOP` work as documented in [API](api.md#whatsapp--apiwhatsapp).
- **Our templates cannot be delivered on the Sandbox.** It allows only Twilio's own pre-approved templates, so `TWILIO_CONTENT_SID_*` stays unset and every safety template is refused (`template_not_configured`) there. Free-form replies to the person's own commands work inside the 24-hour window.
- **Senders usually arrive as a BSUID**, not a phone number. Linking does not need the phone; the person is identified by the BSUID in `ExternalUserId`.

The steps to set the Sandbox up:

1. Set on the API host: `WHATSAPP_PROVIDER=twilio`, `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_WHATSAPP_FROM=whatsapp:+14155238886`, and `TWILIO_WEBHOOK_URL=https://<api-host>`. Redeploy. `GET /api/whatsapp/health` should show `"provider":"twilio","status":"ok"`.
2. In the Twilio Console, open the WhatsApp Sandbox (`https://www.twilio.com/console/sms/whatsapp/sandbox`, Sandbox settings → Sandbox configuration). Set **When a message comes in** to `https://<api-host>/api/whatsapp/twilio/webhook`, method `POST`, and **Status callback URL** to `https://<api-host>/api/whatsapp/twilio/status`. The URLs must match `TWILIO_WEBHOOK_URL` exactly: same scheme and host, no trailing slash. Each send also asks for status callbacks at that status URL.
3. **Join.** Every phone used in the demo first sends `join <your-sandbox-code>` (shown in the Sandbox page) to +1 415 523 8886 from WhatsApp, and waits for Twilio's confirmation. A number that has not joined cannot receive messages (Twilio error 63015, stored on the outbound row). The join lasts three days; after that, send `join <code>` again.
4. Send any text to the Sandbox number. You should get the acknowledgement with a pointer to `HELP`, and see one `inbound` row and one `outbound` row in `whatsappmessages`, with `providerId` starting `SM`.
5. **Link your account.** In the app, open Alert preferences → WhatsApp → Connect, and send the `LINK <code>` it shows (the button opens WhatsApp with it filled in) within 15 minutes. The card switches to Connected.
6. **Link a contact.** In Safety preferences, tap Invite on WhatsApp for a contact and forward the message. The contact joins the Sandbox (step 3), then sends the `LINK <code>` within 7 days. Their badge turns to "On WhatsApp" with their WhatsApp name.

**24-hour window.** A message from the user opens a 24-hour window for free-form replies (sending `join` counts). Replies to commands always answer a message the user just sent, so they are inside the window. To refresh the window before a demo, send any message to the Sandbox number again.

**Template limits.** Outside the window the Sandbox allows only its own pre-approved templates (appointment reminders, order notifications, verification codes). Custom templates cannot be used in the Sandbox, so SafeRoute's safety templates are refused there.

**Senders without a phone number.** A WhatsApp user with a username may reach the Sandbox as a BSUID, for example `From=whatsapp:KE.3690423947798358`, instead of their phone number. SafeRoute stores that value and replies to it as-is. If a reply ever fails with Twilio error 21211 ("not a valid phone number"), check the inbound message's **From** in Twilio's Messaging logs.

#### Arrival watch demo on the Sandbox (Sprint 3)

**The 24-hour precondition.** Our check-in templates (`walk_started`, `arrival`, `arrived_late`, `walk_cancelled`, `missed_checkin`) cannot be sent from the Sandbox, so a contact only receives "started walking", "arrived", "arrived late", "cancelled" or "not arrived" on WhatsApp if **they** messaged the Sandbox number in the last 24 hours. Joining the Sandbox, `LINK`, or any message counts. Outside that window the contact is refused (`outside_window`), the student is told in chat, and the expiry alert still goes out by SMS and email.

1. **Contact joins.** On the contact's phone, send `join <your-sandbox-code>` to +1 415 523 8886.
2. **Contact links.** The student opens Safety preferences, taps Invite on WhatsApp for that contact, and shares the invite. The contact sends the `LINK <code>` from it. The badge turns to "On WhatsApp".
3. **Contact sends "hi".** Any message in the last 24 hours opens their window (step 1 or 2 already did; send "hi" again before a demo on a later day).
4. **Student starts a watch.** From the student's linked WhatsApp, send `WALK 10 to hostel tell Mum` (use the contact's saved name or relationship). The reply lists how each contact will hear. The contact gets "started walking". The web app's Safe Check-in screen shows the same check-in with "Started on WhatsApp".
5. **Arrive, or let it expire.** Send `ARRIVED`: the contact gets "arrived safely". Or wait for the deadline: within about a minute the contact gets "has not arrived" on WhatsApp and an SMS, and sending `ARRIVED` within 24 hours then gives them "has now arrived safely (late)" once. `EXTEND 15`, `CANCEL` and `STATUS` also work.

The Sandbox sends at most one message every three seconds, so the contact's messages can arrive a few seconds after the student's reply.

#### Contact replies demo on the Sandbox (Sprint 4)

Same precondition as above: the contact must have messaged the Sandbox in the last 24 hours, or they never receive the alert and so cannot answer it.

1. With the contact linked and their window open, let a `WALK 5` expire (or press SOS in the app). The contact gets the alert with "Reply ON MY WAY, REACHED or SECURITY".
2. The contact sends `ON MY WAY`. The student gets an app notification (and a WhatsApp note inside their window).
3. The contact sends `REACHED`. Missed check-in: Safe Check-in history shows it handled by them. SOS: the Dashboard banner says they reached the student, but the SOS **stays open**; other contacts hear "<name> says they have reached <student>".
4. The contact sends `SECURITY`. They get the campus number, or 999 and 112 when `CAMPUS_SECURITY_PHONE` is empty. Admins get a notification.
5. Close the SOS: the student sends `CLOSE SOS` (or taps "I'm safe" on the Dashboard), or an admin uses Close in the admin "SOS & alerts" tab. Since Sprint 5, `SAFE` does not close an SOS: it answers a welfare check.

#### Welfare check demo on the Sandbox (Sprint 5)

Needs the student's phone (linked), two contacts' phones (linked, each has messaged the Sandbox in the last 24 hours) and an admin account. The timeout and limits are in `backend/config/welfareCheck.js`; the watcher runs every 60 seconds, so "5 minutes" means 5 to 6.

1. **Start.** The first contact sends `CHECK`. They get "We asked <name> if they are safe…". The student gets the question on WhatsApp (inside their window) and an app notification, and the Dashboard shows the "is checking on you" card.
2. **Safe.** The student sends `SAFE` (or taps I'm safe). The contact gets "<name> says they are safe". The Check-in page shows it under Safety checks.
3. **Call me.** Another `CHECK`, then `CALL ME`: the contact is asked to call, with the student's number.
4. **No answer.** Another `CHECK`, and the student does nothing. After 5 to 6 minutes the requester gets "No reply…", the other contact gets "<requester> asked SafeRoute to check on <name>…", and the admin tab lists it. The second contact sends `REACHED`: recorded, and the check is still unanswered. The student then sends `SAFE`: both contacts get the late answer.
5. **Need help.** Another `CHECK`, then `NEED HELP`: an SOS goes out (WhatsApp and SMS) and the requester is told. With the SOS open, `SAFE` says "Your SOS is still open. Reply CLOSE SOS to end it."; `CLOSE SOS` closes it.
6. **Refusals.** From a phone that is not a saved contact, `CHECK` gets the refusal and the student gets nothing. With "Let my contacts check on me" off, the contact is told checks are not available.

#### Incident report demo on the Sandbox (Sprint 6)

Needs the student's phone (linked, opted in, has messaged the Sandbox in the last 24 hours), a second signed-in user near the same place for the nearby alert, and an admin account.

1. **Text.** The student sends `REPORT theft bag taken at gate C`. The reply says it is saved (theft, unverified), how to add a location, photos or a voice note, `CANCEL REPORT` within 5 minutes, and "For an emergency, send SOS or call 999."
2. **Location.** Send a location pin (attach → Location). The reply says it was added.
3. **Photo.** Send a photo. A few seconds later: "Photo added to your report." In the admin Incidents tab the report shows WhatsApp and Unverified badges and the photo, with "visible to admins only until verified".
4. **Voice note.** Send a voice note. With `TRANSCRIPTION_PROVIDER=openai` the first one brings the one-time notice; the admin tab then shows the audio and the transcript labelled machine-generated and unverified. With `none` it reads "transcript unavailable".
5. **Nearby alert.** About 5 to 6 minutes after `REPORT`, the second user gets the nearby incident alert (not before).
6. **Verify.** In the admin tab, Verify. The photo URL now opens without signing in.
7. **Cancel.** Send `REPORT test`, then `CANCEL REPORT`: it disappears and only a tombstone remains (`reporttombstones`). After 5 minutes `CANCEL REPORT` says it is too late.
8. **Refusals.** A file renamed to `.jpg` is refused; a photo with no report open is not saved.

**Other limits.** The Sandbox sends at most one message every three seconds, is shared and shows Twilio's branding, and is not for load testing. Switching back to Meta is `WHATSAPP_PROVIDER=meta` and a redeploy; the Twilio webhooks then answer `404`.

Check the webhook signature helper without MongoDB:

```bash
cd backend
node scripts/check-whatsapp-webhook.js
```

Generate VAPID keys with:

```bash
cd backend
node scripts/generate-vapid-keys.js
```

## Frontend environment

| Variable | Required | Purpose |
| --- | --- | --- |
| `VITE_BACKEND_URL` | No | API origin without `/api`. Default `http://localhost:5000` |

Vite only exposes variables prefixed with `VITE_`.

## Scripts

### Backend

| Command | Effect |
| --- | --- |
| `npm run dev` | Nodemon on `server.js` |
| `npm start` | `node server.js` |
| `npm run seed:locations` | Insert the Juja location directory |
| `npm run geocode:locations` | Geocode location rows |
| `npm test` | `node:test` + supertest against an in-memory MongoDB (`mongodb-memory-server`, downloads a `mongod` binary on first run). Tests load `app.js` only: no `.env`, no port, no watcher, and every outbound HTTP call is intercepted. Runs in CI as **Backend tests** |
| `node scripts/check-whatsapp-webhook.js` | WhatsApp checks for Meta and Twilio: signatures, payload reading, duplicate deliveries, status order. No database, no network. Runs in CI |
| `node scripts/check-modules-load.js` | Load every backend module without starting the server or MongoDB. Uses throwaway VAPID keys when none are set. Runs in CI |

Admin helpers, run with `node` from `backend/` after `MONGODB_URI` is set:

- `scripts/createAdmin.js` promotes or creates an admin
- `scripts/fixUserRole.js` repairs a role field

### Frontend

| Command | Effect |
| --- | --- |
| `npm run dev` | Vite on port 8080 |
| `npm run build` | Production build, including the service worker |
| `npm run preview` | Serve the production build |
| `npm run lint` | ESLint |
| `npm run generate-icons` | PWA icons |

## Seeded campus data

`backend/seeds/locations.seed.js` holds named Juja places (campus, hospital, markets, police, and similar). Route search uses this collection. An empty database still calculates a route between two coordinates. Search by place name needs the seed.

## CORS in local development

The API allows `http://localhost:8080` and `http://127.0.0.1:8080` in addition to `CLIENT_URL`. Use one host consistently. A page on `localhost` calling an API that only echoes cookies to `127.0.0.1` will look logged out.

## Production notes that affect local behaviour

- The check-in watcher starts when the server listens (`npm test` never starts it). Leaving `npm run dev` running will send real SMS if Africa's Talking is configured and a check-in expires.
- Incident uploads from the app go to `backend/uploads` on the machine running the API. That directory is not a shared volume. A redeploy on a host with an ephemeral disk drops the files.
- Photos and voice notes from WhatsApp reports are stored in MongoDB GridFS (bucket `incidentMedia`), so they survive redeploys. The free Atlas tier holds 512 MB for data and files together, so `TOTAL_MEDIA_BYTES` in `backend/config/incidentIntake.js` is 400 MB; new files are refused once it is reached. Raise it only on a bigger cluster.
- `CLIENT_URL` is baked into links inside emails. For local mail tests, set it to `http://localhost:8080`.

## Documentation

Behaviour described in `docs/` should be updated in the same change as the code it describes. The [roadmap](roadmap.md) is the list of work that is intentionally not in the code yet. Branch names, commit messages, and review are in [CONTRIBUTING.md](../CONTRIBUTING.md).
