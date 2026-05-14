const express = require('express');
const path = require('path');
const mongoose = require('mongoose');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const http = require('http');
const socketIo = require('socket.io');
const jwt = require('jsonwebtoken');
require('dotenv').config();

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
const User = require('./models/User');

const app = express();
const server = http.createServer(app);
const allowedClientOrigins = [
    process.env.CLIENT_URL || "https://safe-route-alpha.vercel.app",
    "http://localhost:8080",
    "http://127.0.0.1:8080",
];

const io = socketIo(server, {
    cors: {
        origin: true, // allow all origins (DEV ONLY)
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

const limiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 100
});
app.use(limiter);

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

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

// Attach Socket.io to requests before routes so controllers can emit events.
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
app.use('/uploads', express.static(path.join(__dirname, 'uploads'))); // Serve uploaded images

// Socket.io for real-time features
io.on('connection', (socket) => {
    console.log('⚡ User connected:', socket.id);

    socket.on('join-user-room', (userId) => {
        socket.join(`user-${userId}`);
        console.log(`User ${userId} joined room`);
    });

    socket.on('join-admin-room', async () => {
        try {
            const token = socket.handshake.auth?.token;
            if (!token) return;

            const decoded = jwt.verify(token, process.env.JWT_SECRET);
            const user = await User.findById(decoded.id).select('role');

            if (user?.role === 'admin') {
                socket.join('admins');
                console.log(`Admin ${user._id} joined admin room`);
            }
        } catch (error) {
            console.warn('Admin socket room join rejected:', error.message);
        }
    });

    socket.on('report-incident', (data) => {
        // Incidents are persisted through the HTTP API and reviewed by admins
        // after submission. Avoid rebroadcasting raw reports to every client.
        console.log('Incident report socket event received:', data?.type || 'unknown');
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
});

module.exports = app;
