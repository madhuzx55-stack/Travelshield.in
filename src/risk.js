/*
 * Risk assessment engine.
 * A transparent, rule-based weighted model: every factor adds or removes points and is returned with
 * a plain-language reason, so tourists and the control room can see WHY a level was given.
 *
 *   score 0-100  ->  SAFE (< 35) | MODERATE (35-64) | HIGH (>= 65)
 *
 * Factors: geo-fence zone containment, proximity to a risk zone, time of day, recent incidents nearby,
 * unusual movement (impossible speed between two GPS fixes), extended inactivity, GPS accuracy.
 */
const store = require("./store");
const { haversine, clamp } = require("./util");

const ZONE_POINTS = { RESTRICTED: 70, HIGH: 50, MODERATE: 28, SAFE: -12 };
const APPROACH_BUFFER_M = 300;

const DEFAULT_SETTINGS = {
    id: "system",
    inactivityMinutes: 45,
    sosCountdownSeconds: 5,
    autoIncidentOnRestricted: true,
    nightStartHour: 21,
    nightEndHour: 5,
    nearbyIncidentRadiusM: 1500,
};

async function getSettings() {
    const s = await store.byId("settings", "system");
    return { ...DEFAULT_SETTINGS, ...(s || {}) };
}

let zoneCache = { at: 0, zones: [] };
async function activeZones(force = false) {
    if (force || Date.now() - zoneCache.at > 5000) {
        zoneCache = { at: Date.now(), zones: await store.find("zones", { active: true }, { sort: "name" }) };
    }
    return zoneCache.zones;
}
const invalidateZones = () => { zoneCache.at = 0; };

const levelFor = (score) => (score >= 65 ? "HIGH" : score >= 35 ? "MODERATE" : "SAFE");
const ORDER = { SAFE: 0, MODERATE: 1, HIGH: 2, RESTRICTED: 3 };

/* Which zones contain the point (sorted most severe first) */
function zonesAt(lat, lng, zones) {
    return zones
        .map((z) => ({ zone: z, distance: haversine(lat, lng, z.lat, z.lng) }))
        .filter((x) => x.distance <= x.zone.radiusM)
        .sort((a, b) => (ORDER[b.zone.type] ?? 0) - (ORDER[a.zone.type] ?? 0));
}

async function assess({ lat, lng, accuracy = null, at = new Date(), previous = null, userId = null }) {
    const settings = await getSettings();
    const zones = await activeZones();
    const factors = [];
    let score = 10; // baseline: travelling in an unfamiliar place
    factors.push({ key: "baseline", label: "Baseline travel exposure", points: 10, detail: "Every trip starts with a small baseline risk." });

    // 1. geo-fence containment
    const inside = zonesAt(lat, lng, zones);
    const top = inside[0]?.zone || null;
    if (top) {
        const pts = ZONE_POINTS[top.type] ?? 0;
        score += pts;
        factors.push({
            key: "zone", label: top.type === "SAFE" ? `Inside safe zone: ${top.name}` : `Inside ${top.type.toLowerCase()} zone: ${top.name}`,
            points: pts, detail: top.description || "",
        });
    } else {
        // 2. approaching a risk zone
        const near = zones
            .filter((z) => z.type !== "SAFE")
            .map((z) => ({ z, edge: haversine(lat, lng, z.lat, z.lng) - z.radiusM }))
            .filter((x) => x.edge > 0 && x.edge <= APPROACH_BUFFER_M)
            .sort((a, b) => a.edge - b.edge)[0];
        if (near) {
            score += 12;
            factors.push({ key: "approach", label: `Approaching ${near.z.name}`, points: 12, detail: `${Math.round(near.edge)} m from the boundary of a ${near.z.type.toLowerCase()} zone.` });
        }
    }

    // 3. time of day
    const hour = new Date(at).getHours();
    const night = settings.nightStartHour > settings.nightEndHour
        ? hour >= settings.nightStartHour || hour < settings.nightEndHour
        : hour >= settings.nightStartHour && hour < settings.nightEndHour;
    if (night) {
        score += 12;
        factors.push({ key: "night", label: "Night-time travel", points: 12, detail: "Fewer people and services are around after dark." });
    }

    // 4. recent incidents nearby (last 48 h)
    const since = new Date(Date.now() - 48 * 3600 * 1000).toISOString();
    const recent = await store.find("incidents", { createdAt: { $gte: since } }, { sort: null });
    const nearby = recent.filter((i) => i.latitude != null && haversine(lat, lng, i.latitude, i.longitude) <= settings.nearbyIncidentRadiusM && i.userId !== userId);
    if (nearby.length) {
        const pts = Math.min(21, nearby.length * 7);
        score += pts;
        factors.push({ key: "incidents", label: `${nearby.length} incident${nearby.length > 1 ? "s" : ""} reported nearby`, points: pts, detail: `Reported within ${(settings.nearbyIncidentRadiusM / 1000).toFixed(1)} km in the last 48 hours.` });
    }

    // 5. unusual movement: an impossible jump between two fixes
    if (previous && previous.latitude != null) {
        const meters = haversine(previous.latitude, previous.longitude, lat, lng);
        const hours = Math.max(1 / 3600, (new Date(at) - new Date(previous.createdAt)) / 3600000);
        const kmh = meters / 1000 / hours;
        if (kmh > 160 && meters > 2000) {
            score += 10;
            factors.push({ key: "movement", label: "Unusual movement pattern", points: 10, detail: `Moved ${(meters / 1000).toFixed(1)} km at about ${Math.round(kmh)} km/h since the last fix.` });
        }
    }

    // 6. poor GPS accuracy (informational)
    if (accuracy && accuracy > 500) {
        factors.push({ key: "accuracy", label: "Low location accuracy", points: 0, detail: `Position is accurate to about ${Math.round(accuracy)} m only.` });
    }

    score = clamp(Math.round(score), 0, 100);
    let level = levelFor(score);
    if (top && top.type === "RESTRICTED") level = "HIGH";
    return {
        score, level,
        zone: top ? top.name : "No risk zone",
        zoneType: top ? top.type : null,
        zoneId: top ? top.id : null,
        factors,
        assessedAt: new Date(at).toISOString(),
    };
}

module.exports = { assess, activeZones, invalidateZones, zonesAt, getSettings, DEFAULT_SETTINGS, levelFor };
