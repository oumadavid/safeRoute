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

The Meta callback URL is `https://<api-host>/api/whatsapp/webhook`. Use the same verify token in the Meta app and in `WHATSAPP_VERIFY_TOKEN`.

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
| `npm test` | Placeholder. Exits 1. There is no test suite |
| `node scripts/check-whatsapp-webhook.js` | Check Meta signature verification and payload reading. No database |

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

- The check-in watcher starts when the server listens. Leaving `npm run dev` running will send real SMS if Africa's Talking is configured and a check-in expires.
- Incident uploads go to `backend/uploads` on the machine running the API. That directory is not a shared volume. A redeploy on a host with an ephemeral disk drops the files.
- `CLIENT_URL` is baked into links inside emails. For local mail tests, set it to `http://localhost:8080`.

## Documentation

Behaviour described in `docs/` should be updated in the same change as the code it describes. The [roadmap](roadmap.md) is the list of work that is intentionally not in the code yet. Branch names, commit messages, and review are in [CONTRIBUTING.md](../CONTRIBUTING.md).
