require("dotenv").config({ path: require("path").join(__dirname, ".env") });
const express = require("express");
const path = require("path");
const fs = require("fs");
const store = require("./src/store");
const notify = require("./src/notify");
const ledger = require("./src/ledger");
const safety = require("./src/safety");
const { seedIfEmpty } = require("./src/seed");

const app = express();
const PORT = Number(process.env.PORT || 5000);

app.use(express.json({ limit: "1mb" }));
app.set("trust proxy", 1);
app.disable("x-powered-by");
app.use((req, res, next) => {
    res.set({ "X-Content-Type-Options": "nosniff", "Referrer-Policy": "same-origin" });
    next();
});

/* ---------------- public endpoints ---------------- */
app.get("/api/health", (req, res) => {
    const ch = notify.channels();
    res.json({
        ok: true,
        database: store.mode(),
        emailConfigured: ch.email !== "demo",
        phoneOtpConfigured: ch.sms !== "demo",
        time: new Date().toISOString(),
    });
});

app.get("/api/meta", async (req, res) => {
    const ch = notify.channels();
    const settings = await require("./src/risk").getSettings();
    res.json({
        app: "TravelShield",
        storage: store.mode(),
        delivery: ch,
        demoMode: ch.email === "demo" || ch.sms === "demo",
        sosCountdownSeconds: settings.sosCountdownSeconds,
        demoLogins: String(process.env.SHOW_DEMO_LOGINS || "true") !== "false",
        adminInviteHint: String(process.env.SHOW_DEMO_LOGINS || "true") !== "false" ? process.env.ADMIN_INVITE_CODE || "" : "",
        emergencyNumbers: [
            { label: "National emergency", number: "112" },
            { label: "Police", number: "100" },
            { label: "Ambulance", number: "108" },
            { label: "Tourist helpline", number: "1363" },
            { label: "Women helpline", number: "1091" },
            { label: "Fire", number: "101" },
        ],
        incidentTypes: Object.entries(safety.INCIDENT_TYPES)
            .filter(([k]) => !["GEOFENCE", "INACTIVITY"].includes(k))
            .map(([value, v]) => ({ value, label: v.label, severity: v.severity })),
    });
});

/* QR verification for police / hotels / responders: no login needed, limited fields */
app.get("/api/public/verify/:tid", async (req, res) => {
    const { signTid } = require("./routes/app");
    const tid = String(req.params.tid || "").toUpperCase();
    const user = await store.findOne("users", { touristId: tid });
    if (!user) return res.status(404).json({ valid: false, error: "No tourist is registered with this ID." });
    const sigOk = req.query.sig === signTid(tid);
    const intact = await ledger.recordIntact(user);
    const chain = await ledger.verifyChain();
    const block = await ledger.latestFor(tid);
    const trip = await safety.activeTripFor(user.id);
    res.json({
        valid: sigOk && intact && user.status !== "suspended",
        signature: sigOk, recordIntact: intact, chain, status: user.status,
        touristId: tid,
        fullName: user.fullName,
        nationality: user.nationality || "",
        idType: user.idType || "",
        idRef: user.idType === "Aadhaar" ? user.aadhaarMasked : (user.idRef || "").replace(/.(?=.{3})/g, "•"),
        bloodGroup: user.bloodGroup || "",
        allergies: user.allergies || "",
        emergencyContact: user.emergencyContact?.phone ? { name: user.emergencyContact.name, relation: user.emergencyContact.relation, phone: user.emergencyContact.phone.replace(/\d(?=\d{4})/g, "•") } : null,
        trip: trip ? { title: trip.title, destination: trip.destination?.name, startDate: trip.startDate, endDate: trip.endDate } : null,
        block: block ? { index: block.index, hash: block.hash, timestamp: block.timestamp } : null,
        checkedAt: new Date().toISOString(),
    });
});

app.use("/api/auth", require("./routes/auth"));
app.use("/api/admin", require("./routes/admin"));
app.use("/api", require("./routes/app").router);

app.use("/api", (req, res) => res.status(404).json({ error: "Not found." }));
app.use((err, req, res, next) => { // eslint-disable-line no-unused-vars
    console.error("Unhandled error:", err.message);
    res.status(err.status || 500).json({ error: err.type === "entity.parse.failed" ? "Invalid JSON body." : "Something went wrong on the server." });
});

/* ---------------- web app (prebuilt React UI) ---------------- */
const PUBLIC_DIR = path.join(__dirname, "public");
app.use(express.static(PUBLIC_DIR, { index: false, maxAge: "1h" }));
app.get("*", (req, res) => {
    const index = path.join(PUBLIC_DIR, "index.html");
    if (fs.existsSync(index)) return res.sendFile(index);
    return res.status(500).send("The web interface has not been built. Run setup.bat first.");
});

async function start() {
    const mode = await store.connect();
    if (mode === "local") console.log("Storage: local data file (server/data/travelshield.json). Set MONGODB_URI in .env to use MongoDB.");
    await seedIfEmpty();
    safety.startInactivityMonitor();
    const server = app.listen(PORT, () => {
        const ch = notify.channels();
        console.log("");
        console.log("  TravelShield is running:  http://localhost:" + PORT);
        console.log("  Email OTP: " + (ch.email === "demo" ? "demo mode (codes shown on screen)" : "SMTP") + " | SMS: " + (ch.sms === "demo" ? "demo mode" : ch.sms));
        console.log("");
    });
    server.on("error", (e) => {
        if (e.code === "EADDRINUSE") {
            console.error(`Port ${PORT} is already in use. Close the other TravelShield window or set PORT in .env.`);
            process.exit(1);
        }
        throw e;
    });
}

process.on("SIGINT", () => { try { store.flushNow(); } catch { /* ignore */ } process.exit(0); });
start().catch((e) => {
    console.error("Startup failed:", e.message);
    process.exit(1);
});
