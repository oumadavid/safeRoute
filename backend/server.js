const express = require('express');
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
const checkinRoutes = require('./routes/checkin');
const notificationRoutes = require('./routes/notifications');
const premiumRoutes = require('./routes/premium');

const app = express();
const server = http.createServer(app);
const io = socketIo(server, {
    cors: {
        origin: process.env.CLIENT_URL || "http://localhost:3000",
        methods: ["GET", "POST"]
    }
});

// Debug: Check if environment variables are loaded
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
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 100 // limit each IP to 100 requests per windowMs
});
app.use(limiter);

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Database Connection
const mongoURI = process.env.MONGODB_URI || 'mongodb+srv://daviddage438:1234@saferoute.ewtqh2o.mongodb.net/?retryWrites=true&w=majority&appName=safeRoute';
console.log('Attempting to connect to MongoDB at:', mongoURI);

mongoose.connect(mongoURI, {
    useNewUrlParser: true,
    useUnifiedTopology: true
})
.then(() => {
    console.log('Connected to MongoDB successfully');
})
.catch(err => {
    console.error('MongoDB connection error:', err.message);
    console.error('Check your URI, network, and credentials.');
});

//  Mongoose Connection Events
mongoose.connection.on('connected', () => console.log('Mongoose event: connected'));
mongoose.connection.on('error', (err) => console.log('Mongoose event: error:', err));
mongoose.connection.on('disconnected', () => console.log('Mongoose event: disconnected'));


console.log('authRoutes:', authRoutes);
console.log('userRoutes:', userRoutes);
console.log('routeRoutes:', routeRoutes);
console.log('incidentRoutes:', incidentRoutes);
console.log('checkinRoutes:', checkinRoutes);
console.log('notificationRoutes:', notificationRoutes);
console.log('premiumRoutes:', premiumRoutes);

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/routes', routeRoutes);
app.use('/api/incidents', incidentRoutes);
app.use('/api/checkin', checkinRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/premium', premiumRoutes);

// Socket.io for real-time notifications
io.on('connection', (socket) => {
    console.log('User connected:', socket.id);

    socket.on('join-user-room', (userId) => {
        socket.join(`user-${userId}`);
        console.log(`User ${userId} joined their room`);
    });

    socket.on('report-incident', (data) => {
        socket.broadcast.emit('new-incident', data);
    });

    socket.on('disconnect', () => {
        console.log('User disconnected:', socket.id);
    });
});

// Make io accessible to our router
app.use((req, res, next) => {
    req.io = io;
    next();
});

// Error Handling Middleware
app.use((err, req, res, next) => {
    console.error('❌ Error Middleware:', err.stack);
    res.status(500).json({ message: 'Something went wrong!', error: err.message });
});

// 404 Handler
app.use((req, res) => {
    console.warn(`⚠️ 404 Not Found: ${req.originalUrl}`);
    res.status(404).json({ message: 'Route not found' });
});

const PORT = process.env.PORT || 5000;
server.listen(PORT, () => {
    console.log(`✅ Server is running on port ${PORT}`);
});

module.exports = app;
