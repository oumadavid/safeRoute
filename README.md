# 🛡️ SafeRoute — Campus Safety Progressive Web App

**SafeRoute** is a full-stack **Progressive Web App (PWA)** designed to improve campus safety through real-time alerts, safe route navigation, Checkins and emergency communication tools.  
Built with a modern **React + Vite** frontend and a secure **Node.js + Express + MongoDB** backend, SafeRoute empowers users to make informed, safer travel decisions across campus.

---

## 📱 Key Features

**Interactive Map Navigation** with Leaflet & React-Leaflet  
**Real-Time Alerts and Updates** using Socket.IO  
**User Authentication** (JWT + bcrypt)  
**Push Notifications** for safety updates (Web Push API)  
**Emergency Contact Tools**    
**Offline-Ready PWA** powered by Workbox  
**Robust Validation** with React Hook Form & Zod
**Checkins**
**Admin dashboard** for analytics & incident management
**AI-powered safe route prediction**

---

## Documentation

The system is documented in [`docs/`](docs/README.md): architecture, data model, API, frontend, alerts, security, local setup, and a sprint plan for work that is not built yet (including WhatsApp).

How to branch, commit, and open a pull request is in [`CONTRIBUTING.md`](CONTRIBUTING.md).

---

## 🧩 Tech Stack

### Frontend (PWA)
* [Vite](https://vitejs.dev/)
* [React](https://react.dev/)
* [Tailwind CSS](https://tailwindcss.com/)
* [Radix UI](https://www.radix-ui.com/)
* [TanStack Query](https://tanstack.com/query/latest)
* [React Router DOM](https://reactrouter.com/)
* [Framer Motion](https://www.framer.com/motion/)
* [Leaflet & React-Leaflet](https://leafletjs.com/)
* [Workbox](https://developer.chrome.com/docs/workbox)
* [Zod](https://zod.dev/)

### Backend (API)
* [Node.js](https://nodejs.org/)
* [Express](https://expressjs.com/)
* [MongoDB](https://www.mongodb.com/)
* [Mongoose](https://mongoosejs.com/)
* [Socket.IO](https://socket.io/)
* [JWT](https://jwt.io/)
* [Bcrypt.js](https://www.npmjs.com/package/bcryptjs)
* [Helmet](https://helmetjs.github.io/)
* [Multer](https://github.com/expressjs/multer)
* [Web Push](https://github.com/web-push-libs/web-push)
* [Express Validator](https://express-validator.github.io/)

---

## 🏗️ Project Structure

```
saferoute/
├── frontend/              # React + Vite Progressive Web App
│   ├── src/
│   ├── public/
│   └── package.json
│
└── backend/
    ├── config/               # Express + MongoDB REST API
    ├── controllers/
    ├── middlewares/
    ├── models/
    ├── routes/
    ├── scripts/
    ├── services/
    ├── .env
    ├── server.js
    └── package.json
```

---

## Installation & Setup

### 1️⃣ Clone the Repository
```bash
git clone https://github.com/oumadavid/safeRoute.git
cd safeRoute
```

### 2️⃣ Backend Setup
```bash
cd backend
npm install
```

Create a `.env` file inside the `backend` directory:

```env
PORT=5000
MONGODB_URI=your_mongodb_connection_string
JWT_SECRET=your_jwt_secret
VAPID_PUBLIC_KEY=your_web_push_public_key
VAPID_PRIVATE_KEY=your_web_push_private_key
```

Run the backend server:

```bash
npm run dev
```

By default, your backend runs on `http://localhost:5000`

### 3️⃣ Frontend Setup
```bash
cd ../frontend
npm install
```


Run the frontend in development mode:

```bash
npm run dev
```

Open your browser and visit `http://localhost:8080`

---

## 🌐 Progressive Web App (PWA)

SafeRoute supports offline use and installation on any device.

**Features:**
* Service worker caching (via Workbox)
* Offline mode with cached assets
* "Add to Home Screen" support
* Automatic icon generation via vite-plugin-pwa

To build and preview the PWA:

```bash
npm run build
npm run preview
```

---

## 🧪 Development Commands

### Frontend
```bash
npm run dev        # Start development server
npm run build      # Build production app
npm run preview    # Preview production build
npm run lint       # Run ESLint
```

### Backend
```bash
npm run dev        # Start backend with Nodemon
npm start          # Run production server
```

---


## Tools & Utilities

- **ESLint** — code linting and consistency
- **Prettier** — code formatting
- **Nodemon** — auto-reload for backend
- **Vite PWA Plugin** — handles service workers & manifest generation

---

## 👤 Author

**David Ouma**  
owagedavid2177@gmail.com  
https://oumadavidwebsite.netlify.app/
GitHub: [@oumadavid](https://github.com/oumadavid)

---

## 🚧 Roadmap / Future Enhancements

Future work is split into sprints in [`docs/roadmap.md`](docs/roadmap.md). That plan covers WhatsApp as a long-term channel, then escorts, voice SOS, payments, tests, and a native shell. The items below are included there:

- Real-time GPS tracking for campus escorts
- Voice-assisted emergency alerts
- Native mobile wrapper (via Capacitor or React Native)
