const express = require('express');
const path = require('path');
const mongoose = require('mongoose');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const http = require('http');
const socketIo = require('socket.io');
require('dotenv').config();

const Checkin = require('./models/Checkin');
const User    = require('./models/User');
const { sendCheckinExpiredAlert } = require('./services/emailService');
const smsService = require('./services/smsService');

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
const liveShareService = require('./services/liveShareService');
const notificationService = require('./services/notificationService');
const jwt = require('jsonwebtoken');

const app = express();
// Render (and most cloud hosts) sit behind a reverse proxy that sets
// X-Forwarded-For. Without this, express-rate-limit throws ERR_ERL_UNEXPECTED_X_FORWARDED_FOR.
app.set('trust proxy', 1);
const server = http.createServer(app);
const allowedClientOrigins = [
    process.env.CLIENT_URL || "https://safe-route-alpha.vercel.app",
    "http://localhost:8080",
    "http://127.0.0.1:8080",
];

const io = socketIo(server, {
    cors: {
        origin: allowedClientOrigins,
        methods: ["GET", "POST", "PUT", "DELETE"],
        credentials: true
    }
});

// Debug: Check environment variables
console.log('Environment Variables Loaded:');
console.log('PORT:', process.env.PORT || 5000);
console.log('CLIENT_URL:', process.env.CLIENT_URL || 'https://safe-route-alpha.vercel.app');
console.log('MONGODB_URI:', process.env.MONGODB_URI ? 'Loaded Successfully' : 'Not Found');

// Middleware
app.use(helmet());
app.use(cors({
    origin: allowedClientOrigins,
    credentials: true
}));

liveShareService.attachIo(io);
notificationService.attachIo(io);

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

// MongoDB Connection
const mongoURI = process.env.MONGODB_URI;
console.log('Attempting to connect to MongoDB');

mongoose.connect(mongoURI, {
    useNewUrlParser: true,
    useUnifiedTopology: true
})
.then(() => console.log('✅ Connected to MongoDB successfully'))
.catch(err => {
    console.error('❌ MongoDB connection error:', err.message);
    console.error('Check your URI, network, and credentials.');
});

mongoose.connection.on('connected', () => console.log('Mongoose event: connected'));
mongoose.connection.on('error', (err) => console.log('Mongoose event: error:', err));
mongoose.connection.on('disconnected', () => console.log('Mongoose event: disconnected'));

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
app.use('/uploads', express.static(path.join(__dirname, 'uploads'))); // Serve uploaded images

io.use((socket, next) => {
    const token = socket.handshake.auth?.token;
    if (!token || !process.env.JWT_SECRET) return next();
    try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        socket.data.userId = decoded.id;
    } catch {
        // Public live-map viewers connect without a valid app token.
    }
    next();
});

// Socket.io for real-time features
io.on('connection', (socket) => {
    console.log('⚡ User connected:', socket.id);

    socket.on('join-user-room', (userId) => {
        if (!socket.data.userId || String(socket.data.userId) !== String(userId)) return;
        socket.join(`user-${userId}`);
    });

    socket.on('join-live', (token) => {
        if (typeof token === 'string' && token.length >= 16 && token.length <= 80) {
            socket.join(`live-${token}`);
        }
    });

    socket.on('disconnect', () => {
        console.log('User disconnected:', socket.id);
    });
});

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

const PORT = process.env.PORT || 5000;
server.listen(PORT, () => {
    console.log(`✅ Server running on port ${PORT}`);

    // ── Check-in expiry + reminder watcher (runs every 60 s) ─────────────────
    setInterval(async () => {
        try {
            const now = new Date();
            const reminderWindow = new Date(now.getTime() + 10 * 60 * 1000);

            const dueReminders = await Checkin.find({
                status: 'active',
                reminderSent: { $ne: true },
                endTime: { $gt: now, $lte: reminderWindow },
            }).lean();

            if (dueReminders.length) {
                await Checkin.updateMany(
                    { _id: { $in: dueReminders.map((checkin) => checkin._id) } },
                    { $set: { reminderSent: true } }
                );
                await Promise.allSettled(dueReminders.map((checkin) =>
                    notificationService.notifyUser({
                        userId: checkin.userId,
                        type: 'checkin_reminder',
                        title: 'Check-in ending soon',
                        message: 'Tap to confirm you are safe, or extend your check-in before contacts are alerted.',
                        relatedId: checkin._id,
                        actionUrl: '/safe-checkin',
                        pushTag: `checkin-reminder-${checkin._id}`,
                    })
                ));
            }

            const expired = await Checkin.find({
                status: 'active',
                endTime: { $lte: now },
            }).populate('contactsNotified').lean();

            if (expired.length) {
                await Checkin.updateMany(
                    { _id: { $in: expired.map((checkin) => checkin._id) } },
                    { $set: { status: 'expired' } }
                );

                const userIds = [...new Set(expired.map((checkin) => String(checkin.userId)))];
                const users = await User.find({ _id: { $in: userIds } }).select('firstName lastName').lean();
                const nameById = Object.fromEntries(
                    users.map((user) => [String(user._id), `${user.firstName} ${user.lastName}`.trim()])
                );

                await Promise.allSettled(expired.map(async (checkin) => {
                    await liveShareService.stopByCheckinId(checkin._id);
                    const userName = nameById[String(checkin.userId)] || 'A SafeRoute user';

                    await notificationService.notifyUser({
                        userId: checkin.userId,
                        type: 'checkin_expired',
                        title: 'Check-in time expired',
                        message: 'Your safety check-in ended. We are alerting your emergency contacts now.',
                        relatedId: checkin._id,
                        actionUrl: '/safe-checkin',
                        pushTag: `checkin-expired-${checkin._id}`,
                    });

                    for (const contact of checkin.contactsNotified || []) {
                        if (contact.phone) {
                            smsService.sendCheckinExpiredSMS(contact.phone, userName, checkin.locationString)
                                .catch(err => console.error('[checkin-expiry] SMS error:', err.message));
                        }
                        if (contact.email) {
                            sendCheckinExpiredAlert(contact.email, contact.name, userName, checkin.locationString)
                                .catch(err => console.error('[checkin-expiry] email error:', err.message));
                        }
                    }
                }));
            }
        } catch (err) {
            console.error('[checkin-expiry] watcher error:', err.message);
        }
        try {
            await liveShareService.expireStale();
        } catch (err) {
            console.error('[live-share] expire error:', err.message);
        }
    }, 60_000);
});

module.exports = app;
