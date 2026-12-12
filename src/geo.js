/*
 * Location-based services (all free and keyless):
 *   - Nominatim (OpenStreetMap) for place search and nearby police / hospitals / pharmacies / hotels
 *   - OSRM for road routes and travel time
 *   - Open-Meteo for destination weather
 *   - Wikipedia for a destination photo and summary
 * Results are cached on disk so repeated lookups are instant and work during short network drops.
 */
const fs = require("fs");
const path = require("path");
const store = require("./store");
const { haversine } = require("./util");

const UA = "TravelShield/1.0 (tourist safety web app)";
const CACHE_FILE = path.join(store.DATA_DIR, "geo-cache.json");
let cache = {};
try { cache = JSON.parse(fs.readFileSync(CACHE_FILE, "utf8")); } catch { cache = {}; }
let saveTimer = null;
function saveCache() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
        try { fs.writeFileSync(CACHE_FILE, JSON.stringify(cache)); } catch { /* ignore */ }
    }, 200);
}

async function cached(key, ttlMs, fn) {
    const hit = cache[key];
    if (hit && Date.now() - hit.at < ttlMs) return hit.value;
    try {
        const value = await fn();
        cache[key] = { at: Date.now(), value };
        saveCache();
        return value;
    } catch (error) {
        if (hit) return hit.value; // stale is better than nothing when offline
        throw error;
    }
}

async function getJson(url, timeout = 9000) {
    const r = await fetch(url, { headers: { "User-Agent": UA, Accept: "application/json" }, signal: AbortSignal.timeout(timeout) });
    if (!r.ok) throw new Error(`HTTP ${r.status} from ${new URL(url).host}`);
    return r.json();
}

/* Nominatim allows 1 request per second: queue our calls */
let chain = Promise.resolve();
function nominatim(url) {
    const run = chain.then(async () => {
        const out = await getJson(url);
        await new Promise((r) => setTimeout(r, 1100));
        return out;
    });
    chain = run.catch(() => {});
    return run;
}

async function geocode(q) {
    const query = String(q || "").trim();
    if (query.length < 2) return [];
    return cached(`geo:${query.toLowerCase()}`, 30 * 86400000, async () => {
        const rows = await nominatim(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=6&addressdetails=1&q=${encodeURIComponent(query)}`);
        return rows.map((r) => ({
            name: r.name || r.display_name.split(",")[0],
            label: r.display_name,
            lat: Number(r.lat),
            lng: Number(r.lon),
            type: r.type,
            country: r.address?.country || "",
            state: r.address?.state || "",
        }));
    });
}

async function reverse(lat, lng) {
    return cached(`rev:${lat.toFixed(4)},${lng.toFixed(4)}`, 30 * 86400000, async () => {
        const r = await nominatim(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=17&lat=${lat}&lon=${lng}`);
        return { label: r.display_name || "", short: (r.display_name || "").split(",").slice(0, 3).join(",") };
    });
}

const CATEGORIES = {
    police: { label: "Police stations", terms: ["police station", "police"] },
    hospital: { label: "Hospitals", terms: ["hospital"] },
    pharmacy: { label: "Pharmacies", terms: ["pharmacy"] },
    hotel: { label: "Accommodation", terms: ["hotel"] },
    transit: { label: "Transport hubs", terms: ["railway station", "bus station"] },
};

async function nearby(lat, lng, category) {
    const cat = CATEGORIES[category];
    if (!cat) throw new Error("Unknown category");
    const key = `near:${category}:${lat.toFixed(3)},${lng.toFixed(3)}`;
    return cached(key, 7 * 86400000, async () => {
        const seen = new Set();
        const places = [];
        for (const span of [0.045, 0.12]) {
            for (const term of cat.terms) {
                const vb = [lng - span, lat + span, lng + span, lat - span].join(",");
                const rows = await nominatim(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=20&extratags=1&bounded=1&viewbox=${vb}&q=${encodeURIComponent(term)}`);
                for (const r of rows) {
                    if (seen.has(r.osm_id)) continue;
                    seen.add(r.osm_id);
                    const plat = Number(r.lat);
                    const plng = Number(r.lon);
                    places.push({
                        id: `${r.osm_type}-${r.osm_id}`,
                        name: r.name || r.display_name.split(",")[0],
                        address: r.display_name.split(",").slice(1, 4).join(",").trim(),
                        lat: plat, lng: plng,
                        phone: r.extratags?.phone || r.extratags?.["contact:phone"] || "",
                        open: r.extratags?.opening_hours || "",
                        emergency: r.extratags?.emergency === "yes",
                        type: r.type,
                        distance: Math.round(haversine(lat, lng, plat, plng)),
                    });
                }
            }
            if (places.length >= 6) break;
        }
        return places.sort((a, b) => a.distance - b.distance).slice(0, 15);
    });
}

async function route(from, to, profile = "driving") {
    const key = `route:${profile}:${from.map((n) => n.toFixed(4))}:${to.map((n) => n.toFixed(4))}`;
    return cached(key, 7 * 86400000, async () => {
        const p = profile === "foot" ? "foot" : "driving";
        const host = p === "foot" ? "https://routing.openstreetmap.de/routed-foot" : "https://router.project-osrm.org";
        const data = await getJson(`${host}/route/v1/${p}/${from[1]},${from[0]};${to[1]},${to[0]}?overview=full&geometries=geojson&steps=true`);
        const r = data.routes?.[0];
        if (!r) throw new Error("No route found");
        return {
            distance: Math.round(r.distance),
            duration: Math.round(r.duration),
            coords: r.geometry.coordinates.map(([a, b]) => [b, a]),
            steps: (r.legs?.[0]?.steps || []).slice(0, 25).map((s) => ({
                text: [s.maneuver?.type, s.maneuver?.modifier, s.name ? `onto ${s.name}` : ""].filter(Boolean).join(" "),
                distance: Math.round(s.distance),
            })),
        };
    });
}

const WMO = {
    0: "Clear sky", 1: "Mainly clear", 2: "Partly cloudy", 3: "Overcast", 45: "Fog", 48: "Rime fog",
    51: "Light drizzle", 53: "Drizzle", 55: "Heavy drizzle", 61: "Light rain", 63: "Rain", 65: "Heavy rain",
    71: "Light snow", 73: "Snow", 75: "Heavy snow", 80: "Rain showers", 81: "Heavy showers", 82: "Violent showers",
    95: "Thunderstorm", 96: "Thunderstorm with hail", 99: "Severe thunderstorm",
};

async function weather(lat, lng) {
    return cached(`wx:${lat.toFixed(2)},${lng.toFixed(2)}`, 30 * 60000, async () => {
        const d = await getJson(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,uv_index_max&timezone=auto&forecast_days=4`);
        const advisories = [];
        const c = d.current || {};
        if (c.temperature_2m >= 38) advisories.push("Extreme heat: carry water and avoid outdoor sightseeing between 12 and 4 PM.");
        if (c.temperature_2m <= 2) advisories.push("Freezing temperatures: dress in layers and watch for ice on roads.");
        if ((d.daily?.precipitation_probability_max?.[0] ?? 0) >= 70) advisories.push("Heavy rain likely today: avoid riverbanks, waterfalls and hill roads.");
        if ((c.wind_speed_10m ?? 0) >= 40) advisories.push("Strong winds: beach and boating activities may be unsafe.");
        if ((d.daily?.uv_index_max?.[0] ?? 0) >= 8) advisories.push("Very high UV: use sunscreen and limit midday sun.");
        if ([95, 96, 99].includes(c.weather_code)) advisories.push("Thunderstorm in progress: stay indoors.");
        return {
            current: { temp: c.temperature_2m, feels: c.apparent_temperature, humidity: c.relative_humidity_2m, wind: c.wind_speed_10m, code: c.weather_code, text: WMO[c.weather_code] || "—" },
            daily: (d.daily?.time || []).map((t, i) => ({
                date: t, code: d.daily.weather_code[i], text: WMO[d.daily.weather_code[i]] || "—",
                max: d.daily.temperature_2m_max[i], min: d.daily.temperature_2m_min[i], rain: d.daily.precipitation_probability_max[i],
            })),
            advisories,
        };
    });
}

async function placeInfo(name) {
    const title = String(name || "").split(",")[0].trim();
    if (!title) return null;
    return cached(`wiki:${title.toLowerCase()}`, 30 * 86400000, async () => {
        const d = await getJson(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title.replace(/ /g, "_"))}`);
        const thumb = d.thumbnail?.source ? d.thumbnail.source.replace(/\/\d+px-/, "/1280px-") : "";
        return { title: d.title, extract: d.extract || "", image: thumb, url: d.content_urls?.desktop?.page || "" };
    });
}

module.exports = { geocode, reverse, nearby, route, weather, placeInfo, CATEGORIES };
