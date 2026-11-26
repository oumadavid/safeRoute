// The Express app: middleware, routes, and error handlers. Nothing here listens on a port,
// connects to MongoDB, loads .env, or starts the check-in watcher; server.js does that.
// Tests require this file directly.
const express = require('express');
const path = require('path');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');

const authRoutes = require('./routes/auth');
const userRoutes = require('./routes/users');
const routeRoutes = require('./routes/routes');
const incidentRoutes = require('./routes/incidents');
const checkinRoutes = require('./routes/checkins');
const contactRoutes = require('./routes/contacts');
const notificationRoutes = require('./routes/notifications');
const premiumRoutes = require('./routes/premium');
const userSettingsRoutes = require('./routes/userSettings');
const supportRoutes = require('./routes/support');
const emergencyRoutes = require('./routes/emergency');
const analyticsRoutes = require('./routes/analytics');
const adminRoutes = require('./routes/admin');
const pushRoutes = require('./routes/pushRoutes');
const locationRoutes = require('./routes/locations');
const liveShareRoutes = require('./routes/liveShare');
const whatsappRoutes = require('./routes/whatsapp');
const welfareRoutes = require('./routes/welfare');
const mediaRoutes = require('./routes/media');

const allowedClientOrigins = [
    process.env.CLIENT_URL || "https://safe-route-alpha.vercel.app",
    "http://localhost:8080",
    "http://127.0.0.1:8080",
];

let io = null;
/** server.js passes the Socket.IO server here; routes read it as req.io. Tests leave it null. */
function setIo(value) {
    io = value;
}

const app = express();
// Render (and most cloud hosts) sit behind a reverse proxy that sets
// X-Forwarded-For. Without this, express-rate-limit throws ERR_ERL_UNEXPECTED_X_FORWARDED_FOR.
app.set('trust proxy', 1);

// Middleware
app.use(helmet());
app.use(cors({
    origin: allowedClientOrigins,
    credentials: true
}));

const limiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 400,
});
const hotLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 90,
    standardHeaders: true,
});
const publicLiveLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 30,
    standardHeaders: true,
});
app.use((req, res, next) => {
    if (req.path === '/api/health' || req.path === '/api/whatsapp/webhook') return next();
    if (req.path.startsWith('/api/whatsapp/twilio/')) return next();
    if (req.path.startsWith('/api/live-share/public')) {
        return publicLiveLimiter(req, res, next);
    }
    if (
        req.path.startsWith('/api/live-share') ||
        req.path.startsWith('/api/locations') ||
        req.path === '/api/routes/calculate' ||
        req.path === '/api/user/location'
    ) {
        return hotLimiter(req, res, next);
    }
    return limiter(req, res, next);
});

// Meta signs the raw body. This must run before express.json so the bytes stay intact.
app.use('/api/whatsapp/webhook', express.raw({ type: 'application/json', limit: '1mb' }));
// Twilio signs the form fields exactly as sent; keep the body raw and parse it in the route.
app.use('/api/whatsapp/twilio', express.raw({ type: 'application/x-www-form-urlencoded', limit: '1mb' }));
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));

app.use((req, res, next) => {
    req.io = io;
    next();
});

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/routes', routeRoutes);
app.use('/api/incidents', incidentRoutes);
app.use('/api/checkins', checkinRoutes);
app.use('/api/contacts', contactRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/premium', premiumRoutes);
app.use('/api/user', userSettingsRoutes);
app.use('/api/support', supportRoutes);
app.use('/api/emergency', emergencyRoutes);
app.use('/api/analytics', analyticsRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/push', pushRoutes);
app.use('/api/locations', locationRoutes);
app.use('/api/live-share', liveShareRoutes);
app.use('/api/whatsapp', whatsappRoutes);
app.use('/api/welfare', welfareRoutes);
app.use('/api/media', mediaRoutes);
app.use('/uploads', express.static(path.join(__dirname, 'uploads'))); // Serve uploaded images

// Error Handling
app.use((err, req, res, next) => {
    console.error('Error Middleware:', err.stack);
    res.status(500).json({ message: 'Something went wrong!', error: err.message });
});

// Health Check
app.get('/api/health', (req, res) => {
    res.status(200).json({ status: 'ok' });
});


// 404 Handler
app.use((req, res) => {
    console.warn(`⚠️ 404 Not Found: ${req.originalUrl}`);
    res.status(404).json({ message: 'Route not found' });
});

module.exports = { app, allowedClientOrigins, setIo };
