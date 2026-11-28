# 🛡️ SafeRoute — Campus Safety Progressive Web App

**SafeRoute** is a full-stack **Progressive Web App (PWA)** designed to improve campus safety through rules-scored walking routes, timed safety check-ins, SOS alerts, live location sharing, incident reporting, and a WhatsApp safety channel.  
Built with a **React + TypeScript + Vite** frontend and a **Node.js + Express + MongoDB** backend with **Socket.IO**, SafeRoute connects students, trusted emergency contacts (without requiring them to create an account), and campus administrators.

---

## 📱 Key Features

- **Interactive Map & Safe Route Planning**: Leaflet & React-Leaflet map centered on Juja, paired with OSRM walking directions scored by a rules engine against recent nearby incidents (`safest`, `fastest`, or `balanced` routing with straight-line fallback).
- **Safety Check-Ins (Web & WhatsApp)**: 5–240 minute arrival timers with reminders, extension/cancellation, and automatic expiry alerts via SMS, email, and WhatsApp (`WALK`, `ARRIVED`, `EXTEND`, `CANCEL`, `STATUS`).
- **SOS & Live Location Sharing**: One-tap emergency SOS (and WhatsApp `SOS` / `CLOSE SOS`) plus real-time `sos`, `checkin`, and `walk` tracking links at `/live/:token` for contacts without an account.
- **Incident Reporting & Verification**: In-app incident reports (with up to 5 photos) and WhatsApp chat reports (`REPORT`, location pin, photos, voice notes with optional OpenAI transcription, and a 5-minute `CANCEL REPORT` window). Chat media is stored in MongoDB GridFS with admin-only access until verified.
- **WhatsApp Channel (Meta Cloud API & Twilio Sandbox)**: Signed webhooks, one-time `LINK` codes for students and contacts, explicit opt-in/opt-out (`START`/`JOIN`/`STOP`), contact alert replies (`ON MY WAY`, `REACHED`, `SECURITY`), and contact-initiated welfare checks (`CHECK`, `SAFE`, `NEED HELP`, `CALL ME`).
- **Multi-Channel Notifications**: Real-time Socket.IO events, Web Push (VAPID), Brevo email, Africa's Talking SMS, and an in-app notification inbox.
- **Admin Dashboard**: Incident review and verification, open SOS / missed check-in / welfare check monitoring, user management, broadcast alerts, and exports.
- **Offline-Ready PWA**: Workbox `injectManifest` service worker for asset caching, install prompts, and offline status detection.

---

## 📚 Documentation

System documentation lives in [`docs/`](docs/README.md):

- [Overview](docs/overview.md) — product scope, shipped behaviour, route scoring rules, and known gaps
- [Architecture](docs/architecture.md) — system context, containers, deployment, and request flows
- [Data model](docs/data-model.md) — MongoDB collections and GridFS media storage
- [API](docs/api.md) — REST endpoints, auth, and WhatsApp commands
- [Frontend](docs/frontend.md) — screens, client structure, and PWA details
- [Alerts and realtime](docs/alerts-and-realtime.md) — Socket.IO, push, email, SMS, check-in watcher, and WhatsApp flows
- [Security](docs/security.md) — authentication, rate limits, and webhook verification
- [Development](docs/development.md) — environment variables, Twilio Sandbox walkthrough, and scripts
- [Roadmap](docs/roadmap.md) & [Sprint files](docs/roadmapSprints/README.md) — sprint status and upcoming work
- [Contributing](CONTRIBUTING.md) — branching, commit format, PR rules, and ownership

---

## 🧩 Tech Stack

### Frontend (PWA)
* [Vite](https://vitejs.dev/) & [TypeScript](https://www.typescriptlang.org/)
* [React 18](https://react.dev/) & [React Router DOM](https://reactrouter.com/)
* [Tailwind CSS](https://tailwindcss.com/) & [Radix UI](https://www.radix-ui.com/)
* [TanStack Query](https://tanstack.com/query/latest)
* [Leaflet & React-Leaflet](https://leafletjs.com/)
* [Socket.IO Client](https://socket.io/)
* [Framer Motion](https://www.framer.com/motion/) & [Recharts](https://recharts.org/)
* [React Hook Form](https://react-hook-form.com/) & [Zod](https://zod.dev/)
* [Workbox](https://developer.chrome.com/docs/workbox) (`vite-plugin-pwa`)

### Backend (API)
* [Node.js](https://nodejs.org/) & [Express](https://expressjs.com/)
* [MongoDB](https://www.mongodb.com/) & [Mongoose](https://mongoosejs.com/) (including GridFS `incidentMedia`)
* [Socket.IO](https://socket.io/)
* [JWT](https://jwt.io/), [Bcrypt.js](https://www.npmjs.com/package/bcryptjs), [Helmet](https://helmetjs.github.io/), & [Express Rate Limit](https://github.com/express-rate-limit/express-rate-limit)
* [Express Validator](https://express-validator.github.io/) & [Multer](https://github.com/expressjs/multer)
* [Web Push](https://github.com/web-push-libs/web-push), [Brevo](https://www.brevo.com/) (email), [Africa's Talking](https://africastalking.com/) (SMS)
* [Meta WhatsApp Cloud API](https://developers.facebook.com/docs/whatsapp/cloud-api) & [Twilio WhatsApp API](https://www.twilio.com/docs/whatsapp)
* [OSRM](https://project-osrm.org/) (walking directions) & [OpenAI](https://platform.openai.com/) (optional voice-note transcription)
* `node:test`, [Supertest](https://github.com/ladjs/supertest), & [mongodb-memory-server](https://github.com/nodkz/mongodb-memory-server)

---

## 🏗️ Project Structure

```text
safeRoute/
├── .github/workflows/ci.yml   # CI checks and backend test suite
├── CONTRIBUTING.md            # Branch, commit, and PR workflow
├── docs/                      # Architecture, API, development, and sprint docs
│   └── roadmapSprints/        # Individual sprint specifications & status
├── frontend/                  # React + TypeScript + Vite PWA
│   ├── public/                # Icons, manifest assets, static files
│   ├── src/
│   │   ├── components/        # Shared UI, map, live-share, admin, WhatsApp components
│   │   ├── config/            # Backend URL & WhatsApp UI copy
│   │   ├── context/           # AuthContext
│   │   ├── hooks/
│   │   ├── lib/               # API client, session, Socket.IO, notification helpers
│   │   ├── pages/             # Route-level pages (student, public live map, admin)
│   │   └── sw.ts              # Workbox injectManifest service worker
│   ├── .env.example
│   ├── vercel.json
│   └── package.json
└── backend/                   # Express + MongoDB + Socket.IO API
    ├── config/                # Database, welfare check, incident intake config
    ├── controllers/
    ├── middlewares/           # Auth, upload, validation, rate limiting
    ├── models/                # Mongoose schemas
    ├── routes/                # REST & WhatsApp webhook routers
    ├── scripts/               # CI checks, VAPID generator, admin & geocode helpers
    ├── seeds/                 # Juja campus location directory seed
    ├── services/              # Safety scoring, OSRM, check-in watcher, alerts, WhatsApp
    ├── test/                  # node:test + supertest integration tests
    ├── uploads/               # Local app incident image uploads
    ├── app.js                 # Express app (loaded directly by tests)
    ├── server.js              # Process entrypoint (DB, HTTP/Socket.IO, watcher)
    ├── .env.example
    └── package.json
```

---

## ⚙️ Installation & Setup

### Prerequisites
- **Node.js** (LTS; CI runs Node 22)
- **MongoDB** connection string (`MONGODB_URI`)
- Optional integrations: **VAPID keys** (Web Push), **Brevo** (email), **Africa's Talking** (SMS), **Meta / Twilio** (WhatsApp), and **OpenAI** (voice-note transcription). Without optional keys, the API still boots and logs emails locally.

### 1️⃣ Clone the Repository
```bash
git clone https://github.com/oumadavid/safeRoute.git
cd safeRoute
```

### 2️⃣ Backend Setup
```bash
cd backend
npm install
cp .env.example .env
```

Edit `backend/.env` with at least your database and auth settings (see [`docs/development.md`](docs/development.md#backend-environment) for the full variable reference):

```env
NODE_ENV=development
PORT=5000
MONGODB_URI=your_mongodb_connection_string
JWT_SECRET=your_jwt_secret
CLIENT_URL=http://localhost:8080
```

Optionally generate Web Push VAPID keys and seed the Juja location directory:
```bash
node scripts/generate-vapid-keys.js
npm run seed:locations
```

Start the backend development server:
```bash
npm run dev
```

By default, the API runs on `http://localhost:5000`.

### 3️⃣ Frontend Setup
```bash
cd ../frontend
npm install
cp .env.example .env
```

`frontend/.env` defaults to:
```env
VITE_BACKEND_URL=http://localhost:5000
```

Start the frontend development server:
```bash
npm run dev
```

Open `http://localhost:8080` in your browser.

---

## 🌐 Progressive Web App (PWA)

SafeRoute supports offline asset caching and installation across desktop and mobile devices:
- Custom Workbox `injectManifest` service worker ([`frontend/src/sw.ts`](frontend/src/sw.ts))
- Standalone manifest (`start_url: /dashboard`) and install prompt (`PWAInstallPrompt`, `InstallButton`)
- Offline status banner (`OfflineIndicator`)

To build and preview the production PWA:
```bash
cd frontend
npm run build
npm run preview
```

---

## 🧪 Development, Testing & CI

### Backend (`backend/`)
```bash
npm run dev                              # Start API with Nodemon
npm start                                # Start production server
npm test                                 # Run node:test + Supertest suite (in-memory MongoDB)
npm run seed:locations                   # Seed Juja campus locations
npm run geocode:locations                # Geocode location entries
node scripts/check-modules-load.js       # Verify all backend modules load cleanly
node scripts/check-whatsapp-webhook.js   # Verify Meta & Twilio webhook signatures and parsing
node scripts/generate-vapid-keys.js      # Generate Web Push VAPID key pair
```

### Frontend (`frontend/`)
```bash
npm run dev              # Start Vite dev server on port 8080
npm run build            # Build production bundle & service worker
npm run build:dev        # Build in development mode
npm run preview          # Preview production build
npm run lint             # Run ESLint
npm run generate-icons   # Generate PWA icons
```

### Continuous Integration
GitHub Actions ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)) runs on pushes and pull requests to `main`:
- **Backend checks** (required on `main`): loads every backend module and runs WhatsApp webhook verification checks.
- **Backend tests**: runs `npm test` against `mongodb-memory-server`.

---

## 👤 Author

**David Ouma**  
owagedavid2177@gmail.com  
https://oumadavidwebsite.netlify.app/  
GitHub: [@oumadavid](https://github.com/oumadavid)

---

## 🚧 Roadmap & Sprint Status

Roadmap details and dependencies live in [`docs/roadmap.md`](docs/roadmap.md) and [`docs/roadmapSprints/`](docs/roadmapSprints/README.md):

- **Completed Twilio sandbox proof (with open items noted per sprint)**:
  - Sprint 1: WhatsApp channel foundation (Meta & Twilio webhooks, idempotent log, outbound service)
  - Sprint 2: Identity linking (`LINK <code>`) and opt-in/opt-out (`START` / `JOIN` / `STOP`)
  - Sprint 3: Arrival watch (`WALK`, `ARRIVED`, `EXTEND`, `CANCEL`, `STATUS`)
  - Sprint 4: Contact replies (`ON MY WAY`, `REACHED`, `SECURITY`) and `CLOSE SOS`
- **Built & awaiting sandbox proof**:
  - Sprint 5: Contact-initiated welfare checks (`CHECK`, `SAFE`, `NEED HELP`, `CALL ME`)
  - Sprint 6: Incident intake from WhatsApp (`REPORT`, location pins, GridFS photos/voice notes, optional transcription, `CANCEL REPORT`)
- **In progress**:
  - Sprint 11: Quality baseline (backend integration test suite started in `backend/test/`)
- **Planned**:
  - Sprint 7: Campus escorts
  - Sprint 8: Campus alert subscriptions
  - Sprint 9: Voice SOS recording in the web app
  - Sprint 10: Payment-backed premium subscriptions
  - Sprint 12: Native mobile shell (Capacitor, if needed beyond PWA + WhatsApp)
