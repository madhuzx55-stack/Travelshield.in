const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const jwt = require("jsonwebtoken");
const store = require("./store");

/* JWT secret: .env value, or a random one generated once and kept in data/ */
function loadSecret() {
    const fromEnv = process.env.JWT_SECRET;
    if (fromEnv && fromEnv.length >= 32) return fromEnv;
    const file = path.join(store.DATA_DIR, "jwt.secret");
    try {
        if (!fs.existsSync(store.DATA_DIR)) fs.mkdirSync(store.DATA_DIR, { recursive: true });
        if (fs.existsSync(file)) return fs.readFileSync(file, "utf8").trim();
        const secret = crypto.randomBytes(48).toString("hex");
        fs.writeFileSync(file, secret);
        return secret;
    } catch {
        return crypto.randomBytes(48).toString("hex");
    }
}
const TOKEN_SECRET = loadSecret();

function safeUser(user) {
    if (!user) return null;
    return {
        id: user.id,
        fullName: user.fullName,
        email: user.email,
        phone: user.phone,
        role: user.role || "tourist",
        status: user.status || "active",
        touristId: user.touristId || null,
        emailVerified: !!user.emailVerified,
        phoneVerified: !!user.phoneVerified,
        kycVerified: !!user.kycVerified,
        age: user.age || null,
        aadhaarMasked: user.aadhaarMasked || "",
        nationality: user.nationality || "",
        idType: user.idType || "",
        idRef: user.idRef || "",
        emergencyContact: user.emergencyContact || { name: "", phone: "", relation: "" },
        bloodGroup: user.bloodGroup || "",
        allergies: user.allergies || "",
        trackingEnabled: user.trackingEnabled !== false,
        lastLocation: user.lastLocation || null,
        lastCheckInAt: user.lastCheckInAt || null,
        orgName: user.orgName || "",
        createdAt: user.createdAt,
    };
}

function tokenFor(user) {
    return jwt.sign({ id: user.id, email: user.email, role: user.role || "tourist" }, TOKEN_SECRET, { expiresIn: "8h" });
}

function readToken(req) {
    const header = req.headers.authorization || "";
    if (header.startsWith("Bearer ")) return header.slice(7);
    if (req.query && req.query.token) return String(req.query.token); // EventSource cannot send headers
    return "";
}

async function auth(req, res, next) {
    const token = readToken(req);
    if (!token) return res.status(401).json({ error: "Please sign in." });
    try {
        req.user = jwt.verify(token, TOKEN_SECRET);
    } catch {
        return res.status(401).json({ error: "Session expired. Please sign in again." });
    }
    const user = await store.byId("users", req.user.id);
    if (!user) return res.status(401).json({ error: "Account not found. Please sign in again." });
    if (user.status === "suspended") return res.status(403).json({ error: "This account has been suspended by the administrator." });
    req.account = user;
    return next();
}

function requireRole(role) {
    return (req, res, next) => {
        if (req.user?.role === role) return next();
        return res.status(403).json({ error: "This action is restricted to authorized " + role + " accounts." });
    };
}

/* Small in-memory rate limiter for login and OTP endpoints */
const hits = new Map();
function rateLimit(max, windowMs) {
    return (req, res, next) => {
        const key = req.path + "|" + (req.ip || "");
        const t = Date.now();
        const list = (hits.get(key) || []).filter((x) => t - x < windowMs);
        if (list.length >= max) return res.status(429).json({ error: "Too many attempts. Please wait a minute and try again." });
        list.push(t);
        hits.set(key, list);
        return next();
    };
}

module.exports = { safeUser, tokenFor, auth, requireRole, rateLimit, TOKEN_SECRET };
