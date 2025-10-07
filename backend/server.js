const express = require('express');
const path = require('path');
const mongoose = require('mongoose');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const http = require('http');
const socketIo = require('socket.io');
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

const app = express();
const server = http.createServer(app);

const io = socketIo(server, {
    cors: {
        origin: process.env.CLIENT_URL || "http://localhost:3000", // ✅ Adjusted default
        methods: ["GET", "POST", "PUT", "DELETE"],
        credentials: true
    }
});

// Debug: Check environment variables
console.log('Environment Variables Loaded:');
console.log('PORT:', process.env.PORT || 5000);
console.log('CLIENT_URL:', process.env.CLIENT_URL || 'http://localhost:3000');
console.log('MONGODB_URI:', process.env.MONGODB_URI ? 'Loaded Successfully' : 'Not Found');

// Middleware
app.use(helmet());
app.use(cors({
    origin: process.env.CLIENT_URL || "http://localhost:3000",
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
const mongoURI = process.env.MONGODB_URI || 'mongodb://localhost:27017/safecheckin';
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
app.use('/uploads', express.static(path.join(__dirname, 'uploads'))); // Serve uploaded images

// Attach Socket.io to requests
app.use((req, res, next) => {
    req.io = io;
    next();
});

// Socket.io for real-time features
io.on('connection', (socket) => {
    console.log('⚡ User connected:', socket.id);

    socket.on('join-user-room', (userId) => {
        socket.join(`user-${userId}`);
        console.log(`User ${userId} joined room`);
    });

    socket.on('report-incident', (data) => {
        socket.broadcast.emit('new-incident', data);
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

//Error handling middleware for multer file filter errors
app.use((err, req, next) => {
    if (err instanceof multer.MulterError || err.message === 'Only image files are allowed') {
        return res.status(400).json({ message: err.message });
    }
    next(err);
})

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
