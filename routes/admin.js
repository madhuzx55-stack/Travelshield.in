/* Administration: control-room overview, tourists, incidents, GPS records, risk zones, reports, settings */
const express = require("express");
const store = require("../src/store");
const risk = require("../src/risk");
const ledger = require("../src/ledger");
const notify = require("../src/notify");
const safety = require("../src/safety");
const { safeUser, auth, requireRole } = require("../src/auth");
const { now, haversine } = require("../src/util");

const router = express.Router();
router.use(auth, requireRole("admin"));

const DAY = 86400000;
const dayKey = (iso) => iso.slice(0, 10);

router.get("/overview", async (req, res) => {
    const [tourists, incidents, locCount, recentLocs, trips, zones, chain] = await Promise.all([
        store.find("users", { role: "tourist" }, { sort: "fullName" }),
        store.find("incidents", {}),
        store.count("locations"),
        store.find("locations", {}, { limit: 40 }),
        store.find("trips", {}),
        risk.activeZones(),
        ledger.verifyChain(),
    ]);
    const byId = Object.fromEntries(tourists.map((t) => [t.id, t]));
    const live = tourists.filter((t) => t.lastLocation).map((t) => ({
        id: t.id, fullName: t.fullName, touristId: t.touristId, nationality: t.nationality,
        ...t.lastLocation, inactivityAlertAt: t.inactivityAlertAt || null,
        online: Date.now() - new Date(t.lastLocation.at).getTime() < 15 * 60000,
    }));
    const dist = { SAFE: 0, MODERATE: 0, HIGH: 0 };
    live.forEach((l) => { dist[l.level] = (dist[l.level] || 0) + 1; });
    const types = {};
    incidents.forEach((i) => { types[i.typeLabel || i.type] = (types[i.typeLabel || i.type] || 0) + 1; });
    const days = [];
    for (let d = 13; d >= 0; d -= 1) {
        const key = new Date(Date.now() - d * DAY).toISOString().slice(0, 10);
        const list = incidents.filter((i) => dayKey(i.createdAt) === key);
        days.push({ day: new Date(key).toLocaleDateString("en-IN", { day: "numeric", month: "short" }), reported: list.length, resolved: list.filter((i) => i.status === "RESOLVED").length });
    }
    const resolved = incidents.filter((i) => i.acknowledgedAt);
    const avgAck = resolved.length ? Math.round(resolved.reduce((s, i) => s + (new Date(i.acknowledgedAt) - new Date(i.createdAt)), 0) / resolved.length / 60000) : null;
    res.json({
        counts: {
            tourists: tourists.length,
            verified: tourists.filter((t) => t.kycVerified).length,
            activeTrips: trips.filter((t) => t.status === "ACTIVE").length,
            trips: trips.length,
            openIncidents: incidents.filter((i) => i.status !== "RESOLVED").length,
            critical: incidents.filter((i) => i.status !== "RESOLVED" && i.severity === "CRITICAL").length,
            incidents: incidents.length,
            gpsRecords: locCount,
            highRiskNow: live.filter((l) => l.level === "HIGH").length,
            inactivity: tourists.filter((t) => t.inactivityAlertAt).length,
            zones: zones.length,
            online: notify.onlineCount(),
            avgAckMinutes: avgAck,
        },
        riskDistribution: dist,
        incidentTypes: Object.entries(types).map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value),
        incidentTrend: days,
        live,
        zones,
        openIncidents: incidents.filter((i) => i.status !== "RESOLVED").slice(0, 8),
        recentLocations: recentLocs.map((l) => ({ ...l, fullName: byId[l.userId]?.fullName || "Unknown", touristId: byId[l.userId]?.touristId || "" })),
        chain,
        storage: store.mode(),
    });
});

router.get("/tourists", async (req, res) => {
    const [tourists, incidents, trips] = await Promise.all([
        store.find("users", { role: "tourist" }, { sort: "fullName" }),
        store.find("incidents", {}, { sort: null }),
        store.find("trips", {}, { sort: null }),
    ]);
    res.json(tourists.map((t) => {
        const mine = incidents.filter((i) => i.userId === t.id);
        const trip = trips.filter((x) => x.participantIds.includes(t.id)).sort((a, b) => (a.status === "ACTIVE" ? -1 : b.status === "ACTIVE" ? 1 : 0))[0];
        return {
            ...safeUser(t),
            inactivityAlertAt: t.inactivityAlertAt || null,
            incidentCount: mine.length,
            openIncidents: mine.filter((i) => i.status !== "RESOLVED").length,
            trip: trip ? { id: trip.id, title: trip.title, tripCode: trip.tripCode, status: trip.status, destination: trip.destination, startDate: trip.startDate, endDate: trip.endDate } : null,
        };
    }));
});

router.get("/tourists/:id", async (req, res) => {
    const t = await store.byId("users", req.params.id);
    if (!t || t.role !== "tourist") return res.status(404).json({ error: "Tourist not found." });
    const [trail, incidents, trips] = await Promise.all([
        store.find("locations", { userId: t.id }, { limit: 120 }),
        store.find("incidents", { userId: t.id }),
        store.find("trips", { participantIds: t.id }),
    ]);
    const intact = t.touristId ? await ledger.recordIntact(t) : false;
    res.json({ user: { ...safeUser(t), inactivityAlertAt: t.inactivityAlertAt || null }, trail, incidents, trips, identityIntact: intact });
});

router.patch("/tourists/:id", async (req, res) => {
    const t = await store.byId("users", req.params.id);
    if (!t || t.role !== "tourist") return res.status(404).json({ error: "Tourist not found." });
    if (!["active", "suspended"].includes(req.body.status)) return res.status(400).json({ error: "Status must be active or suspended." });
    const saved = await store.update("users", t.id, { status: req.body.status });
    res.json(safeUser(saved));
});

router.post("/tourists/:id/message", async (req, res) => {
    const t = await store.byId("users", req.params.id);
    if (!t) return res.status(404).json({ error: "Tourist not found." });
    const text = String(req.body?.text || "").trim().slice(0, 400);
    if (!text) return res.status(400).json({ error: "Write a message." });
    await notify.notifyUser(t.id, { title: "Message from the control room", body: text, kind: "message", link: "/app/notifications" });
    res.json({ ok: true });
});

/* incidents */
router.get("/incidents", async (req, res) => {
    const filter = {};
    if (req.query.status && req.query.status !== "ALL") filter.status = req.query.status;
    res.json(await store.find("incidents", filter));
});

router.patch("/incidents/:id", async (req, res) => {
    const inc = await store.byId("incidents", req.params.id);
    if (!inc) return res.status(404).json({ error: "Incident not found." });
    try {
        res.json(await safety.setIncidentStatus(inc, { status: req.body.status, note: req.body.note }, req.account));
    } catch (error) {
        res.status(400).json({ error: error.message });
    }
});

/* GPS records */
router.get("/locations", async (req, res) => {
    const filter = {};
    if (req.query.userId) filter.userId = String(req.query.userId);
    if (req.query.level && req.query.level !== "ALL") filter.level = req.query.level;
    const rows = await store.find("locations", filter, { limit: Math.min(1000, Number(req.query.limit) || 300) });
    const users = await store.find("users", { role: "tourist" }, { sort: null });
    const byId = Object.fromEntries(users.map((u) => [u.id, u]));
    res.json(rows.map((l) => ({ ...l, fullName: byId[l.userId]?.fullName || "Unknown", touristId: byId[l.userId]?.touristId || "" })));
});

/* risk zones (geo-fences) */
const ZONE_TYPES = ["RESTRICTED", "HIGH", "MODERATE", "SAFE"];
function zonePatch(b) {
    const out = {};
    if (b.name != null) out.name = String(b.name).trim().slice(0, 80);
    if (b.type != null) {
        if (!ZONE_TYPES.includes(b.type)) throw new Error("Zone type must be RESTRICTED, HIGH, MODERATE or SAFE.");
        out.type = b.type;
    }
    for (const k of ["lat", "lng", "radiusM"]) {
        if (b[k] != null) {
            const v = Number(b[k]);
            if (!Number.isFinite(v)) throw new Error(`Invalid ${k}.`);
            out[k] = v;
        }
    }
    if (out.radiusM != null && (out.radiusM < 50 || out.radiusM > 20000)) throw new Error("Radius must be between 50 m and 20 km.");
    if (b.description != null) out.description = String(b.description).trim().slice(0, 300);
    if (b.city != null) out.city = String(b.city).trim().slice(0, 60);
    if (b.active != null) out.active = !!b.active;
    return out;
}

router.get("/zones", async (req, res) => res.json(await store.find("zones", {}, { sort: "name" })));

router.post("/zones", async (req, res) => {
    try {
        const z = zonePatch(req.body || {});
        if (!z.name || !z.type || z.lat == null || z.lng == null || !z.radiusM) return res.status(400).json({ error: "Name, type, centre and radius are required." });
        const saved = await store.insert("zones", { active: true, city: "", description: "", ...z, createdBy: req.account.fullName });
        risk.invalidateZones();
        res.json(saved);
    } catch (error) {
        res.status(400).json({ error: error.message });
    }
});

router.patch("/zones/:id", async (req, res) => {
    try {
        const saved = await store.update("zones", req.params.id, zonePatch(req.body || {}));
        if (!saved) return res.status(404).json({ error: "Zone not found." });
        risk.invalidateZones();
        res.json(saved);
    } catch (error) {
        res.status(400).json({ error: error.message });
    }
});

router.delete("/zones/:id", async (req, res) => {
    await store.remove("zones", req.params.id);
    risk.invalidateZones();
    res.json({ ok: true });
});

/* broadcast an advisory to every tourist inside / near a zone */
router.post("/zones/:id/broadcast", async (req, res) => {
    const z = await store.byId("zones", req.params.id);
    if (!z) return res.status(404).json({ error: "Zone not found." });
    const text = String(req.body?.text || "").trim().slice(0, 300) || z.description || `Advisory for ${z.name}`;
    const tourists = await store.find("users", { role: "tourist" }, { sort: null });
    const targets = tourists.filter((t) => t.lastLocation && haversine(t.lastLocation.latitude, t.lastLocation.longitude, z.lat, z.lng) <= z.radiusM + 2000);
    for (const t of targets) await notify.notifyUser(t.id, { title: `Advisory: ${z.name}`, body: text, kind: "advisory", link: "/app" });
    res.json({ sent: targets.length });
});

/* settings */
router.get("/settings", async (req, res) => res.json(await risk.getSettings()));
router.patch("/settings", async (req, res) => {
    const cur = await risk.getSettings();
    const b = req.body || {};
    const next = { ...cur };
    if (b.inactivityMinutes != null) next.inactivityMinutes = Math.max(5, Math.min(720, Number(b.inactivityMinutes) || cur.inactivityMinutes));
    if (b.sosCountdownSeconds != null) next.sosCountdownSeconds = Math.max(0, Math.min(30, Number(b.sosCountdownSeconds)));
    if (b.autoIncidentOnRestricted != null) next.autoIncidentOnRestricted = !!b.autoIncidentOnRestricted;
    if (b.nearbyIncidentRadiusM != null) next.nearbyIncidentRadiusM = Math.max(200, Math.min(10000, Number(b.nearbyIncidentRadiusM) || cur.nearbyIncidentRadiusM));
    if (b.nightStartHour != null) next.nightStartHour = Math.max(0, Math.min(23, Number(b.nightStartHour)));
    if (b.nightEndHour != null) next.nightEndHour = Math.max(0, Math.min(23, Number(b.nightEndHour)));
    const exists = await store.byId("settings", "system");
    const saved = exists ? await store.update("settings", "system", next) : await store.insert("settings", next);
    res.json({ ...risk.DEFAULT_SETTINGS, ...saved });
});

router.get("/ledger", async (req, res) => {
    const blocks = await store.find("ledger", {}, { sort: "-index", limit: 100 });
    res.json({ chain: await ledger.verifyChain(), blocks });
});

/* reports (CSV downloads) */
const csvCell = (v) => {
    const s = v == null ? "" : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const toCsv = (rows, cols) => [cols.map((c) => c[0]).join(","), ...rows.map((r) => cols.map((c) => csvCell(c[1](r))).join(","))].join("\r\n");

router.get("/reports/:kind.csv", async (req, res) => {
    const kind = req.params.kind;
    let csv = "";
    if (kind === "incidents") {
        const rows = await store.find("incidents", {});
        csv = toCsv(rows, [
            ["Incident", (r) => r.code], ["Reported at", (r) => r.createdAt], ["Tourist", (r) => r.touristName], ["Tourist ID", (r) => r.touristId],
            ["Type", (r) => r.typeLabel], ["Severity", (r) => r.severity], ["Status", (r) => r.status], ["Source", (r) => r.source],
            ["Latitude", (r) => r.latitude], ["Longitude", (r) => r.longitude], ["Zone", (r) => r.zone], ["Risk", (r) => r.riskLevel],
            ["Message", (r) => r.message], ["Resolved at", (r) => r.resolvedAt || ""],
        ]);
    } else if (kind === "tourists") {
        const rows = await store.find("users", { role: "tourist" }, { sort: "fullName" });
        csv = toCsv(rows, [
            ["Tourist ID", (r) => r.touristId], ["Name", (r) => r.fullName], ["Email", (r) => r.email], ["Phone", (r) => r.phone],
            ["Nationality", (r) => r.nationality], ["ID type", (r) => r.idType], ["Verified", (r) => (r.kycVerified ? "yes" : "no")],
            ["Emergency contact", (r) => [r.emergencyContact?.name, r.emergencyContact?.phone].filter(Boolean).join(" ")],
            ["Last seen", (r) => r.lastLocation?.at || ""], ["Last risk", (r) => r.lastLocation?.level || ""], ["Last zone", (r) => r.lastLocation?.zone || ""],
        ]);
    } else if (kind === "locations") {
        const rows = await store.find("locations", {}, { limit: 5000 });
        const users = Object.fromEntries((await store.find("users", {}, { sort: null })).map((u) => [u.id, u]));
        csv = toCsv(rows, [
            ["Time", (r) => r.createdAt], ["Tourist", (r) => users[r.userId]?.fullName], ["Tourist ID", (r) => users[r.userId]?.touristId],
            ["Latitude", (r) => r.latitude], ["Longitude", (r) => r.longitude], ["Accuracy m", (r) => r.accuracy], ["Risk", (r) => r.level],
            ["Score", (r) => r.score], ["Zone", (r) => r.zone], ["Source", (r) => r.source],
        ]);
    } else {
        return res.status(404).json({ error: "Unknown report." });
    }
    res.set({ "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="travelshield-${kind}-${now().slice(0, 10)}.csv"` });
    res.send("﻿" + csv);
});

module.exports = router;
