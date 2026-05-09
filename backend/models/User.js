const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const { type } = require('os');
const { PassThrough } = require('stream');

const userSchema = new mongoose.Schema({
    username: {
        type: String,
        required: true,
        unique: true,
        trim: true,
        minlength: 3,
        maxlength: 30
    },
    email: {
        type: String,
        required: true,
        unique: true,
        trim: true,
        lowercase: true
    },
    password: {
        type: String,
        required: true,
        minlength: 6
    },
    firstName: {
        type: String,
        required: true,
        trim: true,
        maxlength: 50
    },
    lastName: {
        type: String,
        required: true,
        trim: true,
        maxlength: 50
    },
    phone: {
        type: String,
        trim: true
    },
    role: {
        type: String,
        enum: ['user', 'admin'],
        default: 'user'
    },
    isActive: {
        type: Boolean,
        default: true
    },
    lastActive: {
        type: Date,
        default: Date.now
    },
    adminNotes: {
        type: String
    },
    emergencyContacts: [{
        name: String,
        phone: String,
        relationship: String
    }],
    isPremium: {
        type: Boolean,
        default: false
    },
    premiumExpiry: Date,
    createdAt: {
        type: Date,
        default: Date.now
    },
    preferences: {
        safeMode: { type: Boolean, default: false },
        emergencyContacts: [
            {
                name: String,
                phone: String,
                relationship: String,
            }
        ],
    },
    notificationSettings: {
    email: { type: Boolean, default: true },
    sms: { type: Boolean, default: false },
    push: { type: Boolean, default: true },
    },
    appSettings: {
        theme: {
            type: String,
            enum: ['system', 'light', 'dark'],
            default: 'light'
        },
        distanceUnit: {
            type: String,
            enum: ['kilometers', 'miles'],
            default: 'kilometers'
        },
        routePriority: {
            type: String,
            enum: ['safest', 'fastest', 'balanced'],
            default: 'safest'
        },
        autoRefreshAlerts: {
            type: Boolean,
            default: true
        },
        shareLocation: {
            type: Boolean,
            default: true
        },
        emergencyLocationSharing: {
            type: Boolean,
            default: true
        },
        saveRouteHistory: {
            type: Boolean,
            default: true
        },
        anonymousIncidentReports: {
            type: Boolean,
            default: false
        },
        analyticsConsent: {
            type: Boolean,
            default: false
        }
    },
    savedLocations: [
    {
        name: { type: String, required: true },
        address: String,
        lat: Number,
        lng: Number,
    }
    ]
});

userSchema.pre('save', async function(next) {
    if (!this.isModified('password')) return next();
    this.password = await bcrypt.hash(this.password, 12);
    this.updatedAt = Date.now();
    next();
});

userSchema.methods.correctPassword = async  function(candidatePassword, userPassword) {
    return await bcrypt.compare(candidatePassword, userPassword);
};

module.exports = mongoose.model('User', userSchema);
