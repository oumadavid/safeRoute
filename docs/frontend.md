# Frontend

The client is a React 18 single-page app built with Vite. Pages are lazy-loaded. Server data is cached with TanStack Query for two minutes. Styling is Tailwind. Maps are Leaflet.

The dev server listens on port **8080** (`frontend/vite.config.ts`).

## Navigation

```mermaid
flowchart TD
  start[Open site] --> splash{First visit this session?}
  splash -->|yes| splashScreen[Splash]
  splash -->|no| router[Router]
  splashScreen --> router
  router --> public[Public pages]
  router --> live[Public live map]
  router --> admin[Admin UI]
  router --> app[Protected app shell]

  public --> login[/login]
  public --> signup[/signup]
  public --> welcome[/welcome]
  public --> verify[/verify-email/:token]
  public --> reset[/reset-password/:token]

  live --> livePage["/live/:token"]
  admin --> adminLogin["/sys-admin-x9k2/login"]
  admin --> adminHome["/sys-admin-x9k2"]

  app --> home[/dashboard]
  app --> routes[/route-planner]
  app --> checkin[/safe-checkin]
  app --> profile[/profile]
```

`/` sends a signed-in user to `/dashboard` and everyone else to `/welcome`. A signed-in user who opens `/login` or `/signup` is sent back into the app.

The bottom tab bar is on Home, Routes, Check-in, and Profile. Other screens are stacked inside the same protected shell.

## Screens

| Path | Screen | Role |
| --- | --- | --- |
| `/welcome` | Welcome | Entry for a new visitor |
| `/login`, `/signup` | Auth | Public only |
| `/check-email` | Check email | After signup |
| `/verify-email/:token` | Verify | Confirms the link |
| `/forgot-password`, `/reset-password/:token` | Password reset | Public |
| `/portfolio` | Portfolio | Public, not part of the safety flow |
| `/dashboard` | Home | Map, nearby incidents, shortcuts, live shares the user is watching. While an SOS is open, a banner shows contact replies and an "I'm safe" button that closes it. When a contact is checking on the student, a card offers I'm safe, I need help (with the browser's location) and Call me (placeholder wording) |
| `/route-planner` | Plan | Search a destination, calculate routes, pick one |
| `/navigation` | Turn-by-turn | Follow the chosen route |
| `/safe-checkin` | Check-in | Start, extend, or complete a timer. The active card shows "Started on WhatsApp" for a `WALK` and, per contact, the latest WhatsApp message status or "SMS if you do not arrive"; history shows a late arrival, a cancellation, and the latest contact reply (and who handled it). Below it, Safety checks lists who checked on the student in the last 30 days, when, and the outcome, whatever their welfare setting. WhatsApp wording is placeholder (`config/whatsappCopy.ts`) |
| `/report` | Report | Incident form and photos |
| `/notifications`, `/notifications/:id` | Inbox | List and detail |
| `/profile` | Profile | Account entry |
| `/personal-info` | Personal info | Name, phone, email |
| `/saved-locations` | Saved places | |
| `/safety-preferences` | Safety preferences | Safe mode and emergency contacts. Each contact shows its WhatsApp status (with the name it linked as), an invite to share, and unlink. WhatsApp wording is placeholder (`config/whatsappCopy.ts`) |
| `/settings` | Settings | Theme and app switches |
| `/notification-settings` | Notification settings | Channel and type switches, "Let my contacts check on me" (welfare checks, on by default), and the WhatsApp card: connect with a `LINK` code, switch WhatsApp safety messages on or off, disconnect. Placeholder wording |
| `/analytics` | Analytics | Trends, hotspots, stats |
| `/help` | Help | Opens a support ticket |
| `/premium` | Premium | Shows the flag-based subscription |
| `/live/:token` | Live map | Public. No splash, no login |
| `/sys-admin-x9k2` | Admin dashboard | Hidden path. Still requires an admin token. The Incidents tab shows, for each report, a WhatsApp badge, Verified or Unverified, "No location", the photos and voice notes (fetched with the admin token), the machine-generated transcript, and Verify / Mark unverified (placeholder wording, `components/admin/AdminIncidentReportDetails.tsx`). The "SOS & alerts" tab lists open and recent SOS, missed check-ins and welfare checks with no reply in time, with the latest contact reply, and can close an open SOS (placeholder wording, `components/admin/AdminAlertsPanel.tsx`) |
| `*` | Not found | |

## Client structure

```mermaid
flowchart LR
  ui[Pages and components]
  auth[AuthContext]
  api[Axios api.ts]
  session[session.ts]
  socket[socket.js]
  query[TanStack Query]

  ui --> auth
  ui --> api
  ui --> query
  auth --> session
  api --> session
  api --> socket
  socket --> api
```

- `AuthContext` holds the signed-in user and talks to `/api/auth`.
- `lib/api.ts` attaches the bearer token and, on 401, calls `/api/auth/refresh` once, then retries. Auth endpoints and the public live page do not redirect to login on 401.
- `lib/session.ts` stores the access token in `localStorage` and in a non-HttpOnly cookie. The refresh token is stored in `localStorage`. The user object is in `localStorage` only.
- `lib/socket.js` connects to the API origin with the access token and joins `user-<id>` after connect.
- `LiveSharePinger` posts location while a share is active. The public live page listens for `live-location` in the `live-<token>` room.

## Progressive web app

Workbox uses an inject-manifest service worker (`frontend/src/sw.ts`). The manifest name is SafeRoute, `display` is `standalone`, and `start_url` is `/dashboard`.

The app prompts to install (`PWAInstallPrompt`, `InstallButton`) and shows when the browser is offline (`OfflineIndicator`). Offline support is cached assets, not a full offline copy of incidents or routes. Those still need the API.

Theme follows `next-themes` (`system` by default in the provider). The stored user preference can override it through `ThemeSync`.

## Map defaults

The home map centres on Juja at latitude `-1.1016`, longitude `37.0144`, zoom 16. Nearby incidents on that map use a 3 km radius, matching the backend nearby-alert radius.
