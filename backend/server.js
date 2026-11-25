// Starts SafeRoute: loads .env, connects MongoDB, serves app.js over HTTP + Socket.IO,
// and runs the check-in watcher. The Express app itself lives in app.js so tests can use it
// without any of this.
require('dotenv').config();

const http = require('http');
const mongoose = require('mongoose');
const socketIo = require('socket.io');
const jwt = require('jsonwebtoken');

const checkinWatcher = require('./services/checkinWatcher');
const liveShareService = require('./services/liveShareService');
const notificationService = require('./services/notificationService');
const { app, allowedClientOrigins, setIo } = require('./app');

const server = http.createServer(app);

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

liveShareService.attachIo(io);
notificationService.attachIo(io);
setIo(io);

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

const PORT = process.env.PORT || 5000;
server.listen(PORT, () => {
    console.log(`✅ Server running on port ${PORT}`);

    // ── Check-in expiry + reminder watcher (runs every 60 s) ─────────────────
    setInterval(() => checkinWatcher.runOnce(), 60_000);
});

module.exports = app;
