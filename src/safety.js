/*
 * Safety services shared by the routes:
 *   recordLocation  - GPS fix -> risk assessment -> geo-fence enter/exit events -> alerts
 *   createIncident  - SOS / incident reporting with emergency-contact SMS and control-room alerts
 *   setIncidentStatus - incident workflow (OPEN -> ACKNOWLEDGED -> IN_PROGRESS -> RESOLVED)
 *   startInactivityMonitor - "extended inactivity" detection for tourists on an active trip
 */
const store = require("./store");
const risk = require("./risk");
const notify = require("./notify");
const { incidentCode, now, haversine } = require("./util");

const INCIDENT_TYPES = {
    SOS: { label: "Emergency SOS", severity: "CRITICAL" },
    MEDICAL: { label: "Medical emergency", severity: "CRITICAL" },
    ACCIDENT: { label: "Accident", severity: "HIGH" },
    HARASSMENT: { label: "Harassment / threat", severity: "HIGH" },
    THEFT: { label: "Theft / robbery", severity: "MEDIUM" },
    LOST: { label: "Lost / separated from group", severity: "MEDIUM" },
    GEOFENCE: { label: "Restricted zone breach", severity: "HIGH" },
    INACTIVITY: { label: "Extended inactivity", severity: "MEDIUM" },
    OTHER: { label: "Other safety concern", severity: "LOW" },
};
const STATUSES = ["OPEN", "ACKNOWLEDGED", "IN_PROGRESS", "RESOLVED"];

async function activeTripFor(userId) {
    const trips = await store.find("trips", { participantIds: userId }, { sort: "-createdAt" });
    const today = new Date().toISOString().slice(0, 10);
    return trips.find((t) => t.status === "ACTIVE")
        || trips.find((t) => t.status !== "COMPLETED" && t.startDate <= today && t.endDate >= today)
        || trips.find((t) => t.status === "PLANNED")
        || null;
}

const mapsLink = (lat, lng) => `https://maps.google.com/?q=${lat.toFixed(6)},${lng.toFixed(6)}`;

async function createIncident(user, { type = "SOS", message = "", lat = null, lng = null, accuracy = null, source = "manual" }) {
    const meta = INCIDENT_TYPES[type] || INCIDENT_TYPES.OTHER;
    const trip = await activeTripFor(user.id);
    let assessment = null;
    if (lat != null && lng != null) assessment = await risk.assess({ lat, lng, accuracy, userId: user.id });
    const at = now();
    const incident = {
        code: incidentCode(),
        userId: user.id,
        touristId: user.touristId || "",
        touristName: user.fullName,
        tripId: trip?.id || "",
        tripCode: trip?.tripCode || "",
        type: INCIDENT_TYPES[type] ? type : "OTHER",
        typeLabel: meta.label,
        severity: meta.severity,
        message: String(message || "").slice(0, 1000),
        latitude: lat, longitude: lng, accuracy,
        zone: assessment?.zone || "",
        riskLevel: assessment?.level || "",
        riskScore: assessment?.score ?? null,
        source,
        status: "OPEN",
        timeline: [{ status: "OPEN", note: source === "sos" ? "SOS triggered from the app" : source.startsWith("auto") ? "Raised automatically by monitoring" : "Reported by the tourist", by: source.startsWith("auto") ? "TravelShield monitor" : user.fullName, at }],
        notes: [],
        notified: [],
        createdAt: at,
    };

    // emergency contact SMS (real when an SMS provider is configured, otherwise demo delivery)
    const contact = user.emergencyContact || trip?.emergencyContact;
    if (contact?.phone && source !== "auto-inactivity") {
        const where = lat != null ? ` Location: ${mapsLink(lat, lng)}` : "";
        const r = await notify.sendSms(contact.phone, `TravelShield ALERT: ${user.fullName} (${user.touristId || "tourist"}) reported "${meta.label}".${where} Incident ${incident.code}.`);
        incident.notified.push({ ...r, label: `Emergency contact${contact.name ? ` (${contact.name})` : ""}`, at: now() });
    }
    incident.notified.push({ channel: "dashboard", status: "sent", label: "Control room dashboard", at: now() });

    const saved = await store.insert("incidents", incident);
    await notify.notifyAdmins({
        title: `${meta.severity === "CRITICAL" ? "CRITICAL: " : ""}${meta.label} - ${user.fullName}`,
        body: `${incident.code}${incident.zone ? ` · ${incident.zone}` : ""}${incident.message ? ` · ${incident.message.slice(0, 90)}` : ""}`,
        kind: "incident", link: `/app/admin/incidents?open=${saved.id}`,
    });
    if (source !== "sos" && !source.startsWith("auto")) {
        await notify.notifyUser(user.id, { title: `Incident ${incident.code} logged`, body: "The control room has been alerted and will update you here.", kind: "incident", link: "/app/incidents" });
    }
    notify.pushAdmins("incident", saved);
    notify.push([user.id], "incident", saved);
    return saved;
}

async function setIncidentStatus(incident, { status, note = "" }, actor) {
    if (!STATUSES.includes(status)) throw new Error("Unknown status");
    const entry = { status, note: String(note || "").slice(0, 500), by: actor.fullName, at: now() };
    const patch = { status, timeline: [...(incident.timeline || []), entry] };
    if (status === "RESOLVED") patch.resolvedAt = entry.at;
    if (status === "ACKNOWLEDGED" && !incident.acknowledgedAt) patch.acknowledgedAt = entry.at;
    const saved = await store.update("incidents", incident.id, patch);
    if (actor.id !== incident.userId) {
        await notify.notifyUser(incident.userId, {
            title: `${incident.code}: ${status.replace("_", " ").toLowerCase()}`,
            body: entry.note || `The control room marked your incident as ${status.replace("_", " ").toLowerCase()}.`,
            kind: "incident", link: "/app/incidents",
        });
    }
    notify.pushAdmins("incident", saved);
    notify.push([incident.userId], "incident", saved);
    return saved;
}

async function recordLocation(user, { lat, lng, accuracy = null, source = "gps" }) {
    const prev = user.lastLocation || null;
    const assessment = await risk.assess({
        lat, lng, accuracy, userId: user.id,
        previous: prev ? { latitude: prev.latitude, longitude: prev.longitude, createdAt: prev.at } : null,
    });
    const at = now();
    const loc = await store.insert("locations", {
        userId: user.id, latitude: lat, longitude: lng, accuracy,
        level: assessment.level, score: assessment.score, zone: assessment.zone, zoneType: assessment.zoneType, source, createdAt: at,
    });
    const moved = !prev || haversine(prev.latitude, prev.longitude, lat, lng) > 40;
    const lastLocation = {
        latitude: lat, longitude: lng, accuracy, level: assessment.level, score: assessment.score,
        zone: assessment.zone, zoneType: assessment.zoneType, zoneId: assessment.zoneId, at,
        movedAt: moved ? at : prev?.movedAt || at,
    };
    await store.update("users", user.id, { lastLocation, inactivityAlertAt: null });

    const events = [];
    const prevZone = prev?.zoneId || null;
    if (assessment.zoneId !== prevZone) {
        const zones = await risk.activeZones();
        const left = zones.find((z) => z.id === prevZone);
        if (left && left.type !== "SAFE") {
            events.push({ kind: "exit", zone: left.name, type: left.type });
            await notify.notifyUser(user.id, { title: `You left ${left.name}`, body: "Risk level re-assessed for your new position.", kind: "geofence", link: "/app" });
        }
        if (assessment.zoneId && assessment.zoneType !== "SAFE") {
            const zone = zones.find((z) => z.id === assessment.zoneId);
            events.push({ kind: "enter", zone: assessment.zone, type: assessment.zoneType });
            await notify.notifyUser(user.id, {
                title: `Geo-fence alert: entered ${assessment.zone}`,
                body: zone?.description || `This is a ${assessment.zoneType.toLowerCase()} risk zone. Stay alert and keep to main roads.`,
                kind: "geofence", link: "/app",
            });
            await notify.notifyAdmins({
                title: `Geo-fence: ${user.fullName} entered ${assessment.zone}`,
                body: `${assessment.zoneType} zone · risk ${assessment.score}/100 · ${user.touristId || ""}`,
                kind: "geofence", link: `/app/admin/tourists?open=${user.id}`,
            });
            const settings = await risk.getSettings();
            if (assessment.zoneType === "RESTRICTED" && settings.autoIncidentOnRestricted) {
                const inc = await createIncident({ ...user, lastLocation }, {
                    type: "GEOFENCE", lat, lng, accuracy, source: "auto-geofence",
                    message: `Entered restricted zone "${assessment.zone}".`,
                });
                events.push({ kind: "incident", code: inc.code });
            }
        }
    }
    notify.pushAdmins("location", { userId: user.id, name: user.fullName, touristId: user.touristId, ...lastLocation });
    return { location: loc, risk: assessment, events };
}

/* Extended inactivity: tourist on an active trip, tracking on, no movement for N minutes */
function startInactivityMonitor() {
    const tick = async () => {
        try {
            const settings = await risk.getSettings();
            const limitMs = settings.inactivityMinutes * 60000;
            const tourists = await store.find("users", { role: "tourist" }, { sort: null });
            for (const u of tourists) {
                const last = u.lastLocation;
                if (!last || u.trackingEnabled === false || u.inactivityAlertAt) continue;
                const since = Date.now() - new Date(last.movedAt || last.at).getTime();
                if (since < limitMs) continue;
                if (u.lastCheckInAt && new Date(u.lastCheckInAt) > new Date(last.movedAt || last.at)) continue;
                const trip = await activeTripFor(u.id);
                if (!trip || trip.status !== "ACTIVE") continue;
                const mins = Math.round(since / 60000);
                await store.update("users", u.id, { inactivityAlertAt: now() });
                await notify.notifyUser(u.id, { title: "Are you safe?", body: `No movement detected for ${mins} minutes. Tap "I'm safe" to check in.`, kind: "checkin", link: "/app" });
                await notify.notifyAdmins({ title: `Inactivity: ${u.fullName}`, body: `No movement for ${mins} min near ${last.zone || "last known position"}.`, kind: "inactivity", link: `/app/admin/tourists?open=${u.id}` });
            }
        } catch (error) {
            console.warn("inactivity monitor:", error.message);
        }
    };
    setInterval(tick, 60000).unref();
    setTimeout(tick, 5000).unref();
}

module.exports = { INCIDENT_TYPES, STATUSES, createIncident, setIncidentStatus, recordLocation, activeTripFor, startInactivityMonitor };
