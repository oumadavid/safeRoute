# Architecture

SafeRoute is two deployable apps plus MongoDB and a few external services. The browser never talks to MongoDB. Realtime updates use Socket.IO on the same HTTP server as the API.

## System context

```mermaid
flowchart LR
  student[Student browser]
  contact[Emergency contact]
  admin[Administrator]
  api[SafeRoute API]
  web[SafeRoute PWA]
  db[(MongoDB)]
  osrm[OSRM]
  brevo[Brevo email]
  at[Africas Talking SMS]
  meta[WhatsApp via Meta or Twilio]
  push[Web Push service]

  student --> web
  admin --> web
  contact --> web
  web --> api
  student --> api
  api --> db
  api --> osrm
  api --> brevo
  api --> at
  api --> meta
  meta --> api
  api --> push
  push --> student
  brevo --> contact
  at --> contact
```

The contact opens a live-share link in the same web app. They do not get an account.

## Containers

```mermaid
flowchart TB
  subgraph client [Browser]
    pwa[React PWA<br/>Vite, Leaflet, Workbox]
  end

  subgraph server [Node process]
    http[Express HTTP API]
    io[Socket.IO]
    watcher[Check-in watcher<br/>every 60 seconds]
  end

  subgraph data [Data and files]
    mongo[(MongoDB)]
    uploads[uploads/ on disk<br/>app photos]
    gridfs[(GridFS incidentMedia<br/>WhatsApp report media)]
  end

  pwa -->|REST /api| http
  pwa -->|websocket| io
  http --> mongo
  http --> uploads
  http --> gridfs
  io --> mongo
  watcher --> mongo
  watcher --> http
```

`server.js` loads `.env`, connects MongoDB, creates one HTTP server around the Express app from `app.js`, attaches Socket.IO, and starts the check-in interval after `listen`. `app.js` holds the middleware and routes and starts nothing, so tests load it directly. Uploaded incident images are served from `/uploads`; photos and voice notes from WhatsApp reports are in GridFS and served from `/api/media` with access rules.

## Deployment

| Piece | Where it runs | Notes |
| --- | --- | --- |
| Frontend | Vercel (`frontend/vercel.json` rewrites every path to `index.html`) | Default production origin in the API is `https://safe-route-alpha.vercel.app` |
| API | A Node host behind a reverse proxy | `trust proxy` is set so rate limits read `X-Forwarded-For`. Comments in the email service assume Render, which blocks outbound SMTP |
| Database | MongoDB | Connection string is `MONGODB_URI` |
| Walking routes | Public OSRM by default | Override with `OSRM_BASE_URL` |
| Email | Brevo HTTPS API | Used because SMTP is blocked on the API host |
| SMS | Africa's Talking | Kenya numbers are normalised to E.164 before send |

The frontend origin is `VITE_BACKEND_URL`, defaulting to `http://localhost:5000`. The API allows that origin, `http://127.0.0.1:8080`, and `CLIENT_URL`.

## Request path

```mermaid
sequenceDiagram
  participant Browser
  participant Express
  participant Auth
  participant Handler
  participant Mongo

  Browser->>Express: HTTPS request
  Express->>Express: Helmet, CORS, rate limit, JSON body
  Express->>Auth: protect, when the route requires it
  Auth->>Mongo: Load user, require verified email
  Auth->>Handler: req.user
  Handler->>Mongo: Read or write
  Handler-->>Browser: JSON
```

`req.io` is set on every request so a handler can emit to a user's room.

## Repository layout

```text
safeRoute/
├── frontend/          React + Vite PWA
│   └── src/
│       ├── pages/     Route-level screens
│       ├── components/
│       ├── lib/       API client, sockets, session
│       └── context/   Auth state
├── backend/
│   ├── server.js      Process entry: .env, MongoDB, sockets, check-in watcher
│   ├── app.js         Express app: middleware and routes (tests load this)
│   ├── test/          npm test (node:test, supertest, in-memory MongoDB)
│   ├── routes/        HTTP routers
│   ├── controllers/
│   ├── services/      Safety, OSRM, live share, SMS, email, push, WhatsApp
│   ├── models/
│   ├── middlewares/
│   ├── seeds/         Campus locations
│   └── scripts/
└── docs/              This documentation
```

## Route calculation

```mermaid
sequenceDiagram
  participant App
  participant API
  participant OSRM
  participant Safety
  participant Mongo

  App->>API: POST /api/routes/calculate
  API->>OSRM: Walking alternatives
  alt OSRM fails or breaker is open
    API-->>App: Straight-line fallback routes
  else Routes returned
    API->>Safety: Score each geometry
    Safety->>Mongo: Incidents from the last 30 days in Juja
    Safety-->>API: Score, count, feature labels
    API-->>App: Up to 3 routes, first one recommended
  end
```

Saving a route is a separate call, `POST /api/routes`, and only happens when the user keeps route history on.

## Check-in expiry

The watcher (`services/checkinWatcher.js`) runs inside the API process every 60 seconds. Each check-in is claimed with one atomic update before any alert is sent, so a second instance does not send duplicate SMS, email or WhatsApp alerts for the same check-in. Both instances still run the loop; moving it to a single worker is still in [Sprint 11](roadmapSprints/sprint-11-quality-baseline.md).

Check-ins started in the web app and on WhatsApp (`WALK`) go through one lifecycle service (`services/checkinLifecycle.js`: start, complete, late arrival, cancel, extend), which also tells WhatsApp contacts. See [alerts](alerts-and-realtime.md#arrival-watch-on-whatsapp).

```mermaid
sequenceDiagram
  participant Watcher
  participant Mongo
  participant Student
  participant Contact

  loop Every 60 seconds
    Watcher->>Mongo: Active check-ins ending within 10 minutes
    Watcher->>Student: In-app and push reminder
    Watcher->>Mongo: Active check-ins past endTime
    Watcher->>Mongo: Mark expired, stop linked live share
    Watcher->>Student: In-app and push expiry notice
    Watcher->>Contact: SMS and email
  end
```

## WhatsApp channel

The webhook and the outbound service are in the API. They do not call check-in, SOS, incidents, or live share yet. For each signed inbound message the API resolves the sender to a `WhatsAppIdentity` (BSUID first, phone when shared), stores the message, applies its command (`LINK`, `START`, `STOP`, `HELP`), claims one reply, answers the provider, and then sends the reply. A slow or failing send never delays or fails the webhook response. See [API](api.md#whatsapp-commands) and [data model](data-model.md#whatsappidentity).

Every send passes through one outbound service (`services/whatsappOutbound.js`). It refuses, in code, anything to a person who has not opted in (except a reply to their own command), any free-form message outside the 24-hour window, anything to an opted-out person except the STOP confirmation, and any template that has no approved id. Students and contacts link with one-time codes from the app (`LINK <code>`), because WhatsApp often does not share the phone number.

The provider is chosen by `WHATSAPP_PROVIDER`: `meta` (default, the Meta Cloud API) or `twilio` (Twilio's Messages API, used with the Twilio WhatsApp Sandbox for demos). Both providers feed the same `handleEvents` code, the same `WhatsAppMessage` rows, and the same `sendText(to, body)` call. Only the selected provider's webhook is open.

```mermaid
flowchart LR
  wa[WhatsApp user]
  provider[Meta Cloud API or Twilio]
  hook[Signed webhook]
  out[sendText]
  db[(WhatsAppMessage)]

  wa <--> provider
  provider --> hook
  hook --> db
  hook --> out
  out --> provider
  out --> db
```
