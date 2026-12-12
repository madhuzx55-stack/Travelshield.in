/* Tourist-facing API: profile, overview, trips, live location, risk, incidents, identity, nearby help */
const express = require("express");
const os = require("os");
const QRCode = require("qrcode");
const store = require("../src/store");
const risk = require("../src/risk");
const geo = require("../src/geo");
const ledger = require("../src/ledger");
const notify = require("../src/notify");
const safety = require("../src/safety");
const { safeUser, auth } = require("../src/auth");
const { tripCode, now, sha256, maskTail, haversine } = require("../src/util");

const router = express.Router();
router.use(auth);

const num = (v) => (v === "" || v == null ? NaN : Number(v));
const validLatLng = (lat, lng) => Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;

/* ---------------- profile ---------------- */
router.get("/me", async (req, res) => {
    const trip = await safety.activeTripFor(req.account.id);
    res.json({ user: safeUser(req.account), trip });
});

router.patch("/me", async (req, res) => {
    const b = req.body || {};
    const patch = {};
    if (b.emergencyContact) {
        let phone = String(b.emergencyContact.phone || "").replace(/[\s-]/g, "");
        if (/^\d{10}$/.test(phone)) phone = "+91" + phone;
        if (phone && !/^\+[1-9]\d{7,14}$/.test(phone)) return res.status(400).json({ error: "Emergency contact phone needs a country code, e.g. +919876543210." });
        patch.emergencyContact = { name: String(b.emergencyContact.name || "").trim(), phone, relation: String(b.emergencyContact.relation || "").trim() };
    }
    for (const k of ["bloodGroup", "allergies", "nationality"]) if (b[k] != null) patch[k] = String(b[k]).trim().slice(0, 200);
    if (b.trackingEnabled != null) patch.trackingEnabled = !!b.trackingEnabled;
    const user = await store.update("users", req.account.id, patch);
    res.json({ user: safeUser(user) });
});

router.post("/me/checkin", async (req, res) => {
    const user = await store.update("users", req.account.id, { lastCheckInAt: now(), inactivityAlertAt: null });
    await notify.notifyAdmins({ title: `${user.fullName} checked in: safe`, body: "Tourist confirmed they are safe.", kind: "checkin", link: `/app/admin/tourists?open=${user.id}` });
    res.json({ ok: true, user: safeUser(user) });
});

/* ---------------- overview dashboard ---------------- */
router.get("/overview", async (req, res) => {
    const u = req.account;
    const [trip, incidents, locations, zones, notes] = await Promise.all([
        safety.activeTripFor(u.id),
        store.find("incidents", { userId: u.id }),
        store.find("locations", { userId: u.id }, { limit: 200 }),
        risk.activeZones(),
        store.find("notifications", { userId: u.id }, { limit: 6 }),
    ]);
    const dist = { SAFE: 0, MODERATE: 0, HIGH: 0 };
    locations.forEach((l) => { dist[l.level] = (dist[l.level] || 0) + 1; });
    let current = null;
    if (u.lastLocation) {
        current = await risk.assess({ lat: u.lastLocation.latitude, lng: u.lastLocation.longitude, userId: u.id });
    }
    const since = new Date(Date.now() - 48 * 3600000).toISOString();
    const recentAll = await store.find("incidents", { createdAt: { $gte: since } }, { limit: 50 });
    const nearbyIncidents = u.lastLocation
        ? recentAll.filter((i) => i.latitude != null && i.userId !== u.id && haversine(u.lastLocation.latitude, u.lastLocation.longitude, i.latitude, i.longitude) < 3000)
            .map((i) => ({ id: i.id, typeLabel: i.typeLabel, latitude: i.latitude, longitude: i.longitude, createdAt: i.createdAt, status: i.status }))
        : [];
    res.json({
        user: safeUser(u),
        trip,
        risk: current,
        openIncidents: incidents.filter((i) => i.status !== "RESOLVED").length,
        incidents: incidents.slice(0, 5),
        locationUpdates: locations.length,
        trail: locations.slice(0, 40).reverse().map((l) => ({ lat: l.latitude, lng: l.longitude, level: l.level, at: l.createdAt })),
        riskDistribution: dist,
        zones,
        nearbyIncidents,
        notifications: notes,
        needsCheckIn: !!u.inactivityAlertAt,
        settings: await risk.getSettings(),
    });
});

/* ---------------- trips ---------------- */
async function withMembers(trip) {
    const members = await store.find("users", { id: { $in: trip.participantIds || [] } }, { sort: "fullName" });
    return {
        ...trip,
        members: members.map((m) => ({
            id: m.id, fullName: m.fullName, touristId: m.touristId, nationality: m.nationality,
            isOrganiser: m.id === trip.adminId, lastLocation: m.lastLocation || null,
        })),
    };
}

router.get("/trips", async (req, res) => {
    const trips = await store.find("trips", { participantIds: req.account.id });
    res.json(await Promise.all(trips.map(withMembers)));
});

router.post("/trips", async (req, res) => {
    const b = req.body || {};
    const d = b.destination || {};
    const name = String(d.name || "").trim();
    if (!name) return res.status(400).json({ error: "Choose a destination." });
    if (!b.startDate || !b.endDate) return res.status(400).json({ error: "Enter travel dates." });
    if (b.endDate < b.startDate) return res.status(400).json({ error: "The return date is before the start date." });
    let phone = String(b.emergencyContact?.phone || "").replace(/[\s-]/g, "");
    if (/^\d{10}$/.test(phone)) phone = "+91" + phone;
    if (!phone || !/^\+[1-9]\d{7,14}$/.test(phone)) return res.status(400).json({ error: "Add an emergency contact phone with country code." });
    const today = new Date().toISOString().slice(0, 10);
    const trip = await store.insert("trips", {
        tripCode: tripCode(),
        adminId: req.account.id,
        participantIds: [req.account.id],
        title: String(b.title || `${name} trip`).trim(),
        destination: { name, label: String(d.label || name), lat: num(d.lat) || null, lng: num(d.lng) || null },
        startDate: b.startDate, endDate: b.endDate,
        nationality: String(b.nationality || req.account.nationality || "").trim(),
        idType: String(b.idType || req.account.idType || "").trim(),
        idRef: String(b.idRef || req.account.idRef || "").trim(),
        emergencyContact: { name: String(b.emergencyContact?.name || "").trim(), phone, relation: String(b.emergencyContact?.relation || "").trim() },
        travellers: Math.max(1, Number(b.travellers) || 1),
        purpose: String(b.purpose || "Leisure"),
        accommodation: String(b.accommodation || "").trim(),
        description: String(b.description || "").trim(),
        status: b.startDate <= today && b.endDate >= today ? "ACTIVE" : "PLANNED",
    });
    // carry safety details onto the profile when they are still empty
    const patch = {};
    if (!req.account.emergencyContact?.phone) patch.emergencyContact = trip.emergencyContact;
    if (!req.account.nationality && trip.nationality) patch.nationality = trip.nationality;
    if (Object.keys(patch).length) await store.update("users", req.account.id, patch);
    await notify.notifyUser(req.account.id, { title: `Trip ${trip.tripCode} created`, body: `${trip.title} · ${trip.status === "ACTIVE" ? "safety tracking is active" : "tracking starts on " + trip.startDate}`, kind: "trip", link: "/app/plan" });
    res.json(await withMembers(trip));
});

router.post("/trips/join", async (req, res) => {
    const code = String(req.body?.code || "").trim().toUpperCase();
    if (!/^TS-[A-F0-9]{6,8}$/.test(code)) return res.status(400).json({ error: "Trip ID looks like TS-1A2B3C." });
    const trip = await store.findOne("trips", { tripCode: code });
    if (!trip) return res.status(404).json({ error: "No trip found with this Trip ID." });
    if (trip.status === "COMPLETED") return res.status(400).json({ error: "This trip has already been completed." });
    if ((trip.participantIds || []).includes(req.account.id)) return res.status(409).json({ error: "You are already part of this trip." });
    const saved = await store.update("trips", trip.id, { participantIds: [...trip.participantIds, req.account.id] });
    await notify.notifyUser(trip.adminId, { title: `${req.account.fullName} joined ${trip.tripCode}`, body: trip.title, kind: "trip", link: "/app/plan" });
    res.json(await withMembers(saved));
});

router.patch("/trips/:id", async (req, res) => {
    const trip = await store.byId("trips", req.params.id);
    if (!trip || !(trip.participantIds || []).includes(req.account.id)) return res.status(404).json({ error: "Trip not found." });
    if (trip.adminId !== req.account.id) return res.status(403).json({ error: "Only the trip organiser can change this trip." });
    const patch = {};
    if (["PLANNED", "ACTIVE", "COMPLETED"].includes(req.body.status)) patch.status = req.body.status;
    for (const k of ["title", "accommodation", "description"]) if (req.body[k] != null) patch[k] = String(req.body[k]).trim();
    const saved = await store.update("trips", trip.id, patch);
    res.json(await withMembers(saved));
});

router.post("/trips/:id/leave", async (req, res) => {
    const trip = await store.byId("trips", req.params.id);
    if (!trip || !(trip.participantIds || []).includes(req.account.id)) return res.status(404).json({ error: "Trip not found." });
    if (trip.adminId === req.account.id) return res.status(400).json({ error: "The organiser cannot leave; mark the trip completed instead." });
    await store.update("trips", trip.id, { participantIds: trip.participantIds.filter((x) => x !== req.account.id) });
    res.json({ ok: true });
});

/* ---------------- location tracking + risk ---------------- */
router.post("/locations", async (req, res) => {
    const lat = num(req.body?.lat);
    const lng = num(req.body?.lng);
    if (!validLatLng(lat, lng)) return res.status(400).json({ error: "Invalid coordinates." });
    if (req.account.trackingEnabled === false && req.body.source !== "manual") return res.status(400).json({ error: "Location sharing is turned off in your profile." });
    const out = await safety.recordLocation(req.account, { lat, lng, accuracy: num(req.body.accuracy) || null, source: req.body.source === "manual" ? "manual" : "gps" });
    res.json(out);
});

router.get("/locations", async (req, res) => {
    const rows = await store.find("locations", { userId: req.account.id }, { limit: Math.min(500, Number(req.query.limit) || 100) });
    res.json(rows);
});

router.get("/risk", async (req, res) => {
    const lat = num(req.query.lat);
    const lng = num(req.query.lng);
    if (!validLatLng(lat, lng)) return res.status(400).json({ error: "Invalid coordinates." });
    res.json(await risk.assess({ lat, lng, userId: req.account.id }));
});

router.get("/zones", async (req, res) => res.json(await risk.activeZones()));

/* ---------------- incidents ---------------- */
router.get("/incidents", async (req, res) => {
    res.json(await store.find("incidents", { userId: req.account.id }));
});

router.post("/incidents", async (req, res) => {
    const b = req.body || {};
    const lat = num(b.lat);
    const lng = num(b.lng);
    const type = String(b.type || "SOS").toUpperCase();
    if (!safety.INCIDENT_TYPES[type] || ["GEOFENCE", "INACTIVITY"].includes(type)) return res.status(400).json({ error: "Choose an incident type." });
    const hasLoc = validLatLng(lat, lng);
    let user = req.account;
    if (hasLoc && b.locationSource !== "last") {
        await safety.recordLocation(user, { lat, lng, accuracy: num(b.accuracy) || null, source: b.locationSource === "manual" ? "manual" : "gps" });
        user = await store.byId("users", user.id);
    }
    const incident = await safety.createIncident(user, {
        type, message: b.message, lat: hasLoc ? lat : null, lng: hasLoc ? lng : null,
        accuracy: num(b.accuracy) || null, source: b.source === "sos" ? "sos" : "manual",
    });
    res.json(incident);
});

router.get("/incidents/:id", async (req, res) => {
    const inc = await store.byId("incidents", req.params.id);
    if (!inc || (inc.userId !== req.account.id && req.account.role !== "admin")) return res.status(404).json({ error: "Incident not found." });
    res.json(inc);
});

router.post("/incidents/:id/notes", async (req, res) => {
    const inc = await store.byId("incidents", req.params.id);
    if (!inc || (inc.userId !== req.account.id && req.account.role !== "admin")) return res.status(404).json({ error: "Incident not found." });
    const text = String(req.body?.text || "").trim().slice(0, 600);
    if (!text) return res.status(400).json({ error: "Write a message." });
    const note = { by: req.account.fullName, role: req.account.role, text, at: now() };
    const saved = await store.update("incidents", inc.id, { notes: [...(inc.notes || []), note] });
    if (req.account.role === "admin") {
        await notify.notifyUser(inc.userId, { title: `Control room: ${inc.code}`, body: text, kind: "incident", link: "/app/incidents" });
    } else {
        await notify.notifyAdmins({ title: `${req.account.fullName} on ${inc.code}`, body: text, kind: "incident", link: `/app/admin/incidents?open=${inc.id}` });
    }
    notify.push([inc.userId], "incident", saved);
    notify.pushAdmins("incident", saved);
    res.json(saved);
});

/* the tourist can withdraw a false alarm */
router.post("/incidents/:id/cancel", async (req, res) => {
    const inc = await store.byId("incidents", req.params.id);
    if (!inc || inc.userId !== req.account.id) return res.status(404).json({ error: "Incident not found." });
    if (inc.status === "RESOLVED") return res.status(400).json({ error: "This incident is already resolved." });
    res.json(await safety.setIncidentStatus(inc, { status: "RESOLVED", note: "Cancelled by the tourist (false alarm / safe now)." }, req.account));
});

/* ---------------- digital identity ---------------- */
function lanHost(reqHost) {
    const [host, port] = String(reqHost || "localhost:5000").split(":");
    if (!["localhost", "127.0.0.1"].includes(host)) return reqHost;
    for (const list of Object.values(os.networkInterfaces())) {
        for (const a of list || []) {
            if (a.family === "IPv4" && !a.internal && /^(192\.168|10\.|172\.(1[6-9]|2\d|3[01]))/.test(a.address)) return `${a.address}:${port || 80}`;
        }
    }
    return reqHost;
}
const signTid = (tid) => sha256(tid + ":" + require("../src/auth").TOKEN_SECRET).slice(0, 16);

router.get("/identity", async (req, res) => {
    const u = req.account;
    if (!u.touristId || !u.kycVerified) return res.status(409).json({ error: "Complete identity verification first.", needsVerification: true });
    const trip = await safety.activeTripFor(u.id);
    const block = await ledger.latestFor(u.touristId);
    const chain = await ledger.verifyChain();
    const intact = await ledger.recordIntact(u);
    const proto = req.headers["x-forwarded-proto"] || req.protocol;
    const verifyUrl = `${proto}://${lanHost(req.headers.host)}/verify/${u.touristId}?sig=${signTid(u.touristId)}`;
    const qr = await QRCode.toDataURL(verifyUrl, { margin: 1, width: 360, errorCorrectionLevel: "M", color: { dark: "#0b0b0b", light: "#ffffff" } });
    res.json({
        touristId: u.touristId, fullName: u.fullName, age: u.age, nationality: u.nationality || "",
        idType: u.idType || "", idRef: u.idType === "Aadhaar" ? u.aadhaarMasked : maskTail(u.idRef, 4),
        phone: u.phone, bloodGroup: u.bloodGroup || "", allergies: u.allergies || "",
        emergencyContact: u.emergencyContact || null,
        issuedAt: u.kycAt || u.createdAt,
        validFrom: trip?.startDate || null, validTo: trip?.endDate || null, trip: trip ? { title: trip.title, tripCode: trip.tripCode, destination: trip.destination } : null,
        status: u.status === "suspended" ? "SUSPENDED" : intact ? "VERIFIED" : "MISMATCH",
        verifyUrl, qr, block, chain,
    });
});

/* ---------------- nearby assistance, maps, weather ---------------- */
router.get("/nearby", async (req, res) => {
    const lat = num(req.query.lat);
    const lng = num(req.query.lng);
    const cat = String(req.query.category || "police");
    if (!validLatLng(lat, lng)) return res.status(400).json({ error: "Invalid coordinates." });
    if (cat === "safe") {
        const zones = (await risk.activeZones()).filter((z) => z.type === "SAFE")
            .map((z) => ({ id: z.id, name: z.name, address: z.description, lat: z.lat, lng: z.lng, distance: Math.round(haversine(lat, lng, z.lat, z.lng)), type: "safe zone" }))
            .sort((a, b) => a.distance - b.distance);
        return res.json({ category: cat, places: zones.slice(0, 15), source: "TravelShield safe zones" });
    }
    try {
        res.json({ category: cat, places: await geo.nearby(lat, lng, cat), source: "OpenStreetMap" });
    } catch (error) {
        res.json({ category: cat, places: [], fallback: true, error: "Live place search is unavailable right now: " + error.message });
    }
});

router.get("/route", async (req, res) => {
    const from = String(req.query.from || "").split(",").map(Number);
    const to = String(req.query.to || "").split(",").map(Number);
    if (!validLatLng(from[0], from[1]) || !validLatLng(to[0], to[1])) return res.status(400).json({ error: "Invalid route points." });
    try {
        res.json(await geo.route(from, to, req.query.mode === "foot" ? "foot" : "driving"));
    } catch (error) {
        res.status(502).json({ error: "Routing service unavailable: " + error.message });
    }
});

router.get("/geocode", async (req, res) => {
    try { res.json(await geo.geocode(req.query.q)); } catch (error) { res.status(502).json({ error: "Place search unavailable: " + error.message }); }
});

router.get("/reverse", async (req, res) => {
    const lat = num(req.query.lat);
    const lng = num(req.query.lng);
    if (!validLatLng(lat, lng)) return res.status(400).json({ error: "Invalid coordinates." });
    try { res.json(await geo.reverse(lat, lng)); } catch { res.json({ label: "", short: "" }); }
});

router.get("/weather", async (req, res) => {
    const lat = num(req.query.lat);
    const lng = num(req.query.lng);
    if (!validLatLng(lat, lng)) return res.status(400).json({ error: "Invalid coordinates." });
    try { res.json(await geo.weather(lat, lng)); } catch (error) { res.status(502).json({ error: "Weather unavailable: " + error.message }); }
});

router.get("/place", async (req, res) => {
    try { res.json(await geo.placeInfo(req.query.name)); } catch { res.json(null); }
});

/* ---------------- notifications + live stream ---------------- */
router.get("/notifications", async (req, res) => {
    res.json(await store.find("notifications", { userId: req.account.id }, { limit: 60 }));
});

router.post("/notifications/read", async (req, res) => {
    const ids = Array.isArray(req.body?.ids) ? req.body.ids : null;
    const rows = await store.find("notifications", { userId: req.account.id, read: false }, { sort: null });
    for (const n of rows) if (!ids || ids.includes(n.id)) await store.update("notifications", n.id, { read: true });
    res.json({ ok: true });
});

router.get("/stream", (req, res) => {
    res.set({ "Content-Type": "text/event-stream", "Cache-Control": "no-cache", Connection: "keep-alive", "X-Accel-Buffering": "no" });
    res.flushHeaders();
    res.write(`event: hello\ndata: {"ok":true}\n\n`);
    const detach = notify.attach(req.account.id, req.account.role, res);
    const ping = setInterval(() => { try { res.write(": ping\n\n"); } catch { /* closed */ } }, 25000);
    req.on("close", () => { clearInterval(ping); detach(); });
});

module.exports = { router, signTid };
