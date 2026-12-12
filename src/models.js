/*
 * Mongoose schemas, used when MONGODB_URI is set in .env.
 * Without it the same records are kept in the local file store (see store.js).
 * Dates are stored as ISO strings so both storage modes return identical JSON.
 */
const mongoose = require("mongoose");

const opts = { versionKey: false, minimize: false, strict: false };
const S = mongoose.Schema;

const userSchema = new S({
    id: { type: String, required: true, unique: true, index: true },
    fullName: { type: String, required: true },
    email: { type: String, unique: true, required: true, lowercase: true },
    passwordHash: { type: String, required: true },
    phone: { type: String, required: true },
    role: { type: String, enum: ["tourist", "admin"], default: "tourist" },
    status: { type: String, default: "active" },
    emailVerified: { type: Boolean, default: false },
    phoneVerified: { type: Boolean, default: false },
    kycVerified: { type: Boolean, default: false },
    age: Number,
    aadhaarMasked: String,
    aadhaarHash: String,
    nationality: String,
    idType: String,
    idRef: String,
    emergencyContact: { name: String, phone: String, relation: String },
    bloodGroup: String,
    allergies: String,
    touristId: { type: String, unique: true, sparse: true },
    trackingEnabled: { type: Boolean, default: true },
    lastLocation: S.Types.Mixed,
    lastCheckInAt: String,
    createdAt: String,
}, opts);

const tripSchema = new S({
    id: { type: String, required: true, unique: true, index: true },
    tripCode: { type: String, unique: true, index: true },
    adminId: { type: String, required: true },
    participantIds: [String],
    title: String,
    destination: { name: String, lat: Number, lng: Number },
    startDate: String,
    endDate: String,
    nationality: String,
    idType: String,
    idRef: String,
    emergencyContact: { name: String, phone: String, relation: String },
    description: String,
    status: { type: String, default: "PLANNED" },
    createdAt: String,
}, opts);

const incidentSchema = new S({
    id: { type: String, required: true, unique: true, index: true },
    code: String,
    userId: String,
    touristId: String,
    tripId: String,
    type: String,
    severity: String,
    message: String,
    latitude: Number,
    longitude: Number,
    accuracy: Number,
    zone: String,
    riskLevel: String,
    source: String,
    status: String,
    timeline: [S.Types.Mixed],
    notified: [S.Types.Mixed],
    createdAt: String,
}, opts);

const locationSchema = new S({
    id: { type: String, required: true, unique: true, index: true },
    userId: { type: String, index: true },
    latitude: Number,
    longitude: Number,
    accuracy: Number,
    level: String,
    score: Number,
    zone: String,
    source: String,
    createdAt: String,
}, opts);

const zoneSchema = new S({
    id: { type: String, required: true, unique: true, index: true },
    name: String,
    type: { type: String, enum: ["RESTRICTED", "HIGH", "MODERATE", "SAFE"] },
    lat: Number,
    lng: Number,
    radiusM: Number,
    city: String,
    description: String,
    active: { type: Boolean, default: true },
    createdAt: String,
}, opts);

const generic = () => new S({ id: { type: String, required: true, unique: true, index: true } }, opts);

const MODEL_DEFS = {
    users: ["TSUser", userSchema],
    trips: ["TSTrip", tripSchema],
    incidents: ["TSIncident", incidentSchema],
    locations: ["TSLocation", locationSchema],
    zones: ["TSRiskZone", zoneSchema],
    notifications: ["TSNotification", generic()],
    ledger: ["TSIdentityBlock", generic()],
    settings: ["TSSetting", generic()],
};

function buildModels() {
    const models = {};
    for (const [col, [name, schema]] of Object.entries(MODEL_DEFS)) {
        models[col] = mongoose.models[name] || mongoose.model(name, schema);
    }
    return models;
}

module.exports = { buildModels, COLLECTIONS: Object.keys(MODEL_DEFS) };
