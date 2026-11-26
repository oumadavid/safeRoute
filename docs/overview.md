# Overview

SafeRoute is a campus safety progressive web app. A student plans a walking route, reports what they see, checks in while they are moving, and can alert people they trust. An administrator reviews incidents and broadcasts messages to signed-in users.

The map and scoring logic are centred on Juja. Route safety only considers incidents inside a fixed bounding box around that area (`backend/services/safetyService.js`).

## Who uses it

| Person | How they use SafeRoute today |
| --- | --- |
| Student | Signs up, verifies email, uses the map, routes, check-ins, reports, and SOS |
| Emergency contact | Does not need an account. Receives SMS and email when a check-in expires or an SOS fires, and can open a public live-location link |
| Administrator | Uses a separate admin UI. Role is `admin` on the user record |

WhatsApp is not a product feature yet. The API has a signed webhook, and students and contacts can link their WhatsApp with a code and opt in or out (see "What looks finished but is not" below); no safety flow sends on WhatsApp yet. The long-term intent is a channel for people who will not open the site: a parent, a roommate, or a guard. The map, route drawing, and admin dashboard stay in the web app. See [Roadmap](roadmap.md).

## What is shipped

- Account registration, email verification, password reset, refresh sessions, and lockout after repeated failed logins.
- A home map of the user and nearby incidents, plus a route planner.
- Walking directions from OSRM, scored against recent incidents that fall near the path.
- Incident reports with up to five images, stored on the API server.
- Safety check-ins (5–240 minutes) that remind the student and, on expiry, SMS and email the selected contacts.
- SOS that creates an emergency record, notifies contacts, and can share a live location.
- Live location sessions (`sos`, `checkin`, `walk`) with a public page at `/live/:token`.
- In-app notifications, web push, and admin broadcast to signed-in users.
- Saved places, safety preferences, a support ticket, and a personal analytics view.
- An admin dashboard for users, incidents, broadcasts, and CSV-style reports.

## How route safety actually works

The scorer is a rules engine, not a trained model.

1. OSRM returns up to three distinct walking routes. If OSRM is down, the API returns a straight-line fallback.
2. Incidents from the last 30 days inside the Juja box are loaded (cached for 60 seconds).
3. A route is sampled about every 50 metres. An incident within 120 metres of a sample counts.
4. Each hit subtracts points by severity, with extra weight for theft, less weight after 7 and 14 days, and less weight when the incident is not verified.
5. The score is clamped between 15 and 100. A path with no hits scores 95.
6. Routes are ordered by the user's priority: `safest` (default), `fastest`, or `balanced`.

OSRM calls go through a small cache and a circuit breaker: three failures open the breaker for five minutes.

## What looks finished but is not

These exist in the UI or schema and should not be described as complete:

| Item | Current behaviour |
| --- | --- |
| Premium | `POST /api/premium/subscribe` sets `isPremium` for one month. No payment is taken |
| Admin logs | `GET /api/admin/logs` returns recent incidents. There is no log collection |
| Emergency audio | `EmergencyIncident.audioRecording` is stored on the model and is never written |
| Automated tests | `npm test` in the backend covers the WhatsApp channel, linking and opt-in against an in-memory MongoDB. Registration, check-in expiry and route scoring have no tests yet ([Sprint 11](roadmapSprints/sprint-11-quality-baseline.md)) |
| Nearby routes and incidents | Handlers are marked optional-auth, but `router.use(protect)` runs first, so a caller still needs a verified account |
| Duplicate contact fields | Trusted people live in the `Contact` collection (this is what check-in and SOS use). `User.emergencyContacts` and `User.preferences.emergencyContacts` are separate fields |
| WhatsApp | Students and contacts can link with a code, opt in and opt out (`LINK`, `START`, `STOP`), and opt-in is enforced on every send. A student can start and end an arrival watch on WhatsApp (`WALK`, `ARRIVED`, `EXTEND`, `CANCEL`, `STATUS`) and WhatsApp contacts hear about check-ins; SOS also reaches WhatsApp contacts, contacts can answer alerts (`ON MY WAY`, `REACHED`, `SECURITY`), and only the student (`CLOSE SOS` or the app) or an admin can close an SOS. A saved contact can start a welfare check (`CHECK`); the student answers `SAFE`, `NEED HELP` or `CALL ME` on WhatsApp or in the app, and with no answer in 5 to 6 minutes the other contacts are told. A student can report an incident with `REPORT` and add photos, voice notes (transcribed when a provider is configured) and a location pin; reports arrive unverified for admins, and `CANCEL REPORT` withdraws one within 5 minutes. Our templates are not approved yet, so contacts are reached only inside their 24-hour window. All WhatsApp wording and the WhatsApp screens are placeholders |

## Product rules for later work

- A new channel calls the existing check-in, incident, live-share, and notification services. It does not grow a second safety engine.
- People who never create an account can be told, and can answer, through that channel.
- Messaging uses an official WhatsApp Business API (Africa's Talking already sends SMS; Meta Cloud API is the other supported option). Unofficial WhatsApp clients are out of scope because they violate WhatsApp's terms and can lose the number.
- A person must opt in before SafeRoute messages them. Outside the 24-hour customer-care window, WhatsApp only allows pre-approved templates.
