/*
 * Sample data so the dashboards are meaningful on first run.
 * Everything here is SAMPLE data: demo tourists, sample risk zones and demo incidents, with times
 * generated relative to "now". Run `node src/seed.js --reset` (or reset-demo.bat) to regenerate it.
 */
const bcrypt = require("bcryptjs");
const store = require("./store");
const risk = require("./risk");
const ledger = require("./ledger");
const { verhoeffDigit, maskAadhaar, sha256, incidentCode } = require("./util");

const DEMO_PASSWORD = "Demo@1234";
const MIN = 60000;
const ago = (minutes) => new Date(Date.now() - minutes * MIN).toISOString();
const dayOffset = (days) => new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);
const aadhaar = (base11) => base11 + verhoeffDigit(base11);

const ZONES = [
    // Hyderabad
    { id: "zone_begumpet_af", name: "Begumpet Air Force Station", type: "RESTRICTED", lat: 17.4531, lng: 78.4676, radiusM: 700, city: "Hyderabad", description: "Defence installation. Entry, photography and drones are prohibited." },
    { id: "zone_trimulgherry", name: "Trimulgherry Army Area", type: "RESTRICTED", lat: 17.4700, lng: 78.5150, radiusM: 900, city: "Hyderabad", description: "Cantonment military area. Civilian entry restricted." },
    { id: "zone_laad_bazaar", name: "Charminar - Laad Bazaar crowd zone", type: "MODERATE", lat: 17.3613, lng: 78.4735, radiusM: 450, city: "Hyderabad", description: "Very crowded market lanes. Pickpocket advisory; keep phones and wallets in front pockets." },
    { id: "zone_musi", name: "Musi riverbank (Puranapul)", type: "HIGH", lat: 17.3700, lng: 78.4620, radiusM: 500, city: "Hyderabad", description: "Poorly lit riverbank, flood-prone during heavy rain. Avoid after dark." },
    { id: "zone_golconda", name: "Golconda Fort ramparts", type: "MODERATE", lat: 17.3833, lng: 78.4011, radiusM: 600, city: "Hyderabad", description: "Steep, unfenced edges on the upper ramparts. Fort closes at 5:30 PM." },
    { id: "zone_tankbund", name: "Tank Bund lakefront (late night)", type: "MODERATE", lat: 17.4220, lng: 78.4760, radiusM: 800, city: "Hyderabad", description: "Busy by day, isolated stretches late at night. Stay near lit areas." },
    { id: "zone_tourism_plaza", name: "Telangana Tourism Plaza", type: "SAFE", lat: 17.4437, lng: 78.4665, radiusM: 250, city: "Hyderabad", description: "Tourist help desk, tourist police and travel information." },
    { id: "zone_charminar_ps", name: "Charminar Police Station", type: "SAFE", lat: 17.3627, lng: 78.4770, radiusM: 150, city: "Hyderabad", description: "Police assistance point next to the monument." },
    { id: "zone_hitec_safe", name: "HITEC City police outpost", type: "SAFE", lat: 17.4474, lng: 78.3762, radiusM: 400, city: "Hyderabad", description: "Patrolled business district with police outpost." },
    // Goa
    { id: "zone_baga_currents", name: "Baga beach no-swim zone", type: "HIGH", lat: 15.5560, lng: 73.7510, radiusM: 500, city: "Goa", description: "Strong rip currents near the creek mouth. Swim only between lifeguard flags." },
    { id: "zone_anjuna_cliffs", name: "Anjuna cliffs", type: "MODERATE", lat: 15.5733, lng: 73.7400, radiusM: 400, city: "Goa", description: "Slippery laterite cliffs; unsafe after dark." },
    { id: "zone_calangute_safe", name: "Calangute lifeguard & police post", type: "SAFE", lat: 15.5440, lng: 73.7550, radiusM: 300, city: "Goa", description: "Lifeguard tower and beach police post." },
    { id: "zone_miramar_safe", name: "Miramar beach patrol", type: "SAFE", lat: 15.4800, lng: 73.8070, radiusM: 500, city: "Goa", description: "Patrolled city beach with lifeguards." },
    // Manali
    { id: "zone_rohtang", name: "Rohtang Pass highway", type: "HIGH", lat: 32.3716, lng: 77.2466, radiusM: 3000, city: "Manali", description: "Landslides, black ice and sudden snowfall. Check road status before travel." },
    { id: "zone_solang", name: "Solang valley upper slopes", type: "MODERATE", lat: 32.3166, lng: 77.1572, radiusM: 1500, city: "Manali", description: "Avalanche-prone slopes in winter. Use registered guides." },
    { id: "zone_mallroad_safe", name: "Mall Road police post", type: "SAFE", lat: 32.2432, lng: 77.1892, radiusM: 300, city: "Manali", description: "Police post and tourist information centre." },
];

const PEOPLE = [
    { id: "usr_admin", fullName: "Ananya Rao", email: "admin@travelshield.demo", phone: "+919849012345", role: "admin", orgName: "Tourist Safety Control Room, Hyderabad" },
    { id: "usr_priya", fullName: "Priya Sharma", email: "priya@travelshield.demo", phone: "+919811223344", age: 26, nationality: "Indian", aadhaar: aadhaar("47823915620"), bloodGroup: "B+", allergies: "Penicillin", emergencyContact: { name: "Rakesh Sharma", phone: "+919810098100", relation: "Father" } },
    { id: "usr_emma", fullName: "Emma Clarke", email: "emma@travelshield.demo", phone: "+447700900123", age: 31, nationality: "British", idType: "Passport", idRef: "533380006", bloodGroup: "O+", allergies: "", emergencyContact: { name: "Oliver Clarke", phone: "+447700900456", relation: "Brother" } },
    { id: "usr_kenji", fullName: "Kenji Tanaka", email: "kenji@travelshield.demo", phone: "+819012345678", age: 28, nationality: "Japanese", idType: "Passport", idRef: "TZ1234567", bloodGroup: "A+", allergies: "Peanuts", emergencyContact: { name: "Yui Tanaka", phone: "+819087654321", relation: "Sister" } },
    { id: "usr_arjun", fullName: "Arjun Reddy", email: "arjun@travelshield.demo", phone: "+919908765432", age: 24, nationality: "Indian", aadhaar: aadhaar("63591248807"), bloodGroup: "O-", allergies: "", emergencyContact: { name: "Lakshmi Reddy", phone: "+919908700001", relation: "Mother" } },
    { id: "usr_sofia", fullName: "Sofia Martins", email: "sofia@travelshield.demo", phone: "+351912345678", age: 29, nationality: "Portuguese", idType: "Passport", idRef: "CB4471923", bloodGroup: "AB+", allergies: "", emergencyContact: { name: "Ines Martins", phone: "+351913330000", relation: "Mother" } },
    { id: "usr_daniel", fullName: "Daniel Okafor", email: "daniel@travelshield.demo", phone: "+2348031234567", age: 35, nationality: "Nigerian", idType: "Passport", idRef: "A07519833", bloodGroup: "O+", allergies: "", emergencyContact: { name: "Grace Okafor", phone: "+2348039876543", relation: "Wife" } },
    { id: "usr_rahul", fullName: "Rahul Verma", email: "rahul@travelshield.demo", phone: "+919845011122", age: 33, nationality: "Indian", aadhaar: aadhaar("85214796301"), bloodGroup: "A-", allergies: "", emergencyContact: { name: "Neha Verma", phone: "+919845033344", relation: "Wife" } },
];

// GPS trails: [lat, lng, minutesAgo]
const TRAILS = {
    usr_priya: [[17.3713, 78.4804, 150], [17.3690, 78.4790, 132], [17.3662, 78.4772, 118], [17.3640, 78.4760, 96], [17.3604, 78.4736, 74], [17.3610, 78.4741, 55], [17.3616, 78.4747, 38], [17.3612, 78.4728, 22], [17.3618, 78.4738, 9]],
    usr_emma: [[17.3616, 78.4747, 1500], [17.3612, 78.4723, 1480], [17.3949, 78.3946, 140], [17.3920, 78.3965, 110], [17.3870, 78.3990, 80], [17.3840, 78.4012, 52], [17.3836, 78.4018, 31], [17.3838, 78.4020, 12]],
    usr_kenji: [[17.4100, 78.4733, 190], [17.4140, 78.4745, 170], [17.4185, 78.4752, 150], [17.4210, 78.4758, 128], [17.4222, 78.4761, 104], [17.4224, 78.4763, 82]],
    usr_arjun: [[17.4433, 78.4867, 95], [17.4450, 78.4790, 80], [17.4470, 78.4725, 64], [17.4500, 78.4700, 50], [17.4524, 78.4680, 36], [17.4529, 78.4676, 18]],
    usr_sofia: [[15.5440, 73.7550, 140], [15.5480, 73.7540, 115], [15.5515, 73.7528, 90], [15.5545, 73.7518, 62], [15.5556, 73.7512, 40], [15.5562, 73.7509, 21]],
    usr_daniel: [[15.4989, 73.8278, 120], [15.4930, 73.8200, 95], [15.4870, 73.8130, 70], [15.4820, 73.8085, 44], [15.4803, 73.8072, 15]],
    usr_rahul: [[17.4400, 78.3800, 300], [17.4440, 78.3780, 260], [17.4474, 78.3762, 200]],
};

const TRIPS = [
    { id: "trp_hyd", tripCode: "TS-4F7A21", adminId: "usr_priya", participantIds: ["usr_priya", "usr_emma", "usr_kenji"], title: "Hyderabad Heritage Circuit", destination: { name: "Hyderabad", label: "Hyderabad, Telangana, India", lat: 17.385, lng: 78.4867 }, startDate: dayOffset(-1), endDate: dayOffset(3), travellers: 3, purpose: "Leisure", accommodation: "Taj Falaknuma Palace", description: "Charminar, Golconda Fort, Qutb Shahi Tombs, Salar Jung Museum and Hussain Sagar.", status: "ACTIVE", createdAt: ago(3 * 1440) },
    { id: "trp_ride", tripCode: "TS-9B03C6", adminId: "usr_arjun", participantIds: ["usr_arjun"], title: "Hyderabad Weekend Ride", destination: { name: "Secunderabad", label: "Secunderabad, Telangana, India", lat: 17.4399, lng: 78.4983 }, startDate: dayOffset(0), endDate: dayOffset(1), travellers: 1, purpose: "Leisure", accommodation: "", description: "Bike ride around Secunderabad and Begumpet.", status: "ACTIVE", createdAt: ago(1 * 1440) },
    { id: "trp_goa", tripCode: "TS-2E5D88", adminId: "usr_sofia", participantIds: ["usr_sofia", "usr_daniel"], title: "Goa Coast Week", destination: { name: "Goa", label: "Goa, India", lat: 15.4909, lng: 73.8278 }, startDate: dayOffset(-2), endDate: dayOffset(4), travellers: 2, purpose: "Leisure", accommodation: "Calangute Residency", description: "North Goa beaches, Old Goa churches and Fontainhas.", status: "ACTIVE", createdAt: ago(5 * 1440) },
    { id: "trp_manali", tripCode: "TS-7C1E40", adminId: "usr_rahul", participantIds: ["usr_rahul"], title: "Manali Snow Trek", destination: { name: "Manali", label: "Manali, Himachal Pradesh, India", lat: 32.2432, lng: 77.1892 }, startDate: dayOffset(10), endDate: dayOffset(16), travellers: 4, purpose: "Adventure", accommodation: "Johnson Lodge, Old Manali", description: "Solang valley, Hampta Pass trek and Rohtang (weather permitting).", status: "PLANNED", createdAt: ago(2 * 1440) },
    { id: "trp_jaipur", tripCode: "TS-B81F02", adminId: "usr_priya", participantIds: ["usr_priya"], title: "Jaipur Pink City", destination: { name: "Jaipur", label: "Jaipur, Rajasthan, India", lat: 26.9124, lng: 75.7873 }, startDate: dayOffset(-40), endDate: dayOffset(-36), travellers: 2, purpose: "Leisure", accommodation: "Samode Haveli", description: "Amber Fort, Hawa Mahal, City Palace.", status: "COMPLETED", createdAt: ago(45 * 1440) },
];

// [user, type, minutesAgo, status, message, lat, lng, [extra timeline], notes]
const INCIDENTS = [
    ["usr_sofia", "HARASSMENT", 19, "OPEN", "Two men have been following me along the beach for 10 minutes and won't leave.", 15.5562, 73.7509, [], []],
    ["usr_arjun", "GEOFENCE", 18, "IN_PROGRESS", "Entered restricted zone \"Begumpet Air Force Station\".", 17.4529, 78.4676, [["ACKNOWLEDGED", 15, "Control room called the tourist."], ["IN_PROGRESS", 11, "Patrol from Begumpet PS asked to guide him out."]], [["admin", 14, "Please turn back towards Paradise circle; this is a defence area."], ["tourist", 12, "Sorry, Google Maps routed me here. Turning back now."]]],
    ["usr_kenji", "LOST", 70, "ACKNOWLEDGED", "Separated from my group near Tank Bund, phone battery 8%.", 17.4224, 78.4763, [["ACKNOWLEDGED", 64, "Organiser Priya Sharma informed. Stay near the Buddha statue viewpoint."]], [["admin", 63, "Stay where you are. Your group has your live location."]]],
    ["usr_emma", "THEFT", 1478, "RESOLVED", "My phone was snatched in Laad Bazaar. I'm using my friend's phone.", 17.3612, 78.4723, [["ACKNOWLEDGED", 1470, "Charminar PS informed."], ["IN_PROGRESS", 1440, "FIR registered, CEIR block requested for the IMEI."], ["RESOLVED", 1200, "Tourist issued a copy of the FIR for insurance."]], []],
    ["usr_priya", "MEDICAL", 2900, "RESOLVED", "Feeling dizzy from the heat near Golconda.", 17.3836, 78.4015, [["ACKNOWLEDGED", 2896, "Nearest hospital shared."], ["RESOLVED", 2860, "Tourist rested and rehydrated; no further help needed."]], []],
];
// older resolved incidents spread over the last two weeks for the trends chart
const HISTORY = [
    ["usr_rahul", "THEFT", 3, 17.3616, 78.4747], ["usr_daniel", "ACCIDENT", 4, 15.5553, 73.7517], ["usr_emma", "OTHER", 5, 17.4220, 78.4760],
    ["usr_sofia", "MEDICAL", 6, 15.5440, 73.7550], ["usr_kenji", "LOST", 7, 17.3833, 78.4011], ["usr_priya", "HARASSMENT", 8, 17.3700, 78.4620],
    ["usr_arjun", "ACCIDENT", 9, 17.4433, 78.4867], ["usr_rahul", "OTHER", 10, 17.4474, 78.3762], ["usr_daniel", "THEFT", 11, 15.4989, 73.8278],
    ["usr_sofia", "LOST", 12, 15.5733, 73.7400], ["usr_emma", "MEDICAL", 13, 17.3949, 78.3946], ["usr_priya", "THEFT", 9, 17.3612, 78.4723],
];

async function seed() {
    const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);
    await store.insert("settings", { ...risk.DEFAULT_SETTINGS, createdAt: ago(20 * 1440) });
    await store.insertMany("zones", ZONES.map((z, i) => ({ active: true, createdBy: "Ananya Rao", ...z, createdAt: ago(20 * 1440 - i) })));
    risk.invalidateZones();

    const users = {};
    for (const [i, p] of PEOPLE.entries()) {
        const { aadhaar: aad, ...rest } = p;
        const base = {
            ...rest, passwordHash, status: "active", emailVerified: true, phoneVerified: true, trackingEnabled: true,
            emergencyContact: p.emergencyContact || { name: "", phone: "", relation: "" },
            createdAt: ago((12 - i) * 1440), lastCheckInAt: new Date().toISOString(),
        };
        if (p.role !== "admin") {
            base.role = "tourist";
            base.kycVerified = true;
            base.kycAt = ago((12 - i) * 1440 - 20);
            base.touristId = `TID-${base.kycAt.slice(0, 10).replace(/-/g, "")}-${sha256(p.email).slice(0, 8).toUpperCase()}`;
            if (aad) Object.assign(base, { idType: "Aadhaar", aadhaarHash: sha256(aad + ":travelshield"), aadhaarMasked: maskAadhaar(aad), idRef: maskAadhaar(aad) });
        } else {
            base.kycVerified = true;
        }
        users[p.id] = await store.insert("users", base);
    }
    for (const p of PEOPLE) {
        if (users[p.id].touristId) await ledger.append("ISSUED", users[p.id]);
    }

    await store.insertMany("trips", TRIPS);

    const tripOf = (uid) => TRIPS.find((t) => t.participantIds.includes(uid) && t.status === "ACTIVE") || TRIPS.find((t) => t.participantIds.includes(uid));
    const meta = require("./safety").INCIDENT_TYPES;
    const incidentDocs = [];
    for (const [uid, type, mins, status, message, lat, lng, extra, notes] of INCIDENTS) {
        const u = users[uid];
        const trip = tripOf(uid);
        const a = await risk.assess({ lat, lng, at: new Date(Date.now() - mins * MIN), userId: uid });
        const auto = type === "GEOFENCE";
        incidentDocs.push({
            code: incidentCode(), userId: uid, touristId: u.touristId, touristName: u.fullName, tripId: trip?.id || "", tripCode: trip?.tripCode || "",
            type, typeLabel: meta[type].label, severity: meta[type].severity, message, latitude: lat, longitude: lng, accuracy: 18,
            zone: a.zone, riskLevel: a.level, riskScore: a.score, source: auto ? "auto-geofence" : type === "HARASSMENT" ? "sos" : "manual",
            status,
            timeline: [
                { status: "OPEN", note: auto ? "Raised automatically by monitoring" : type === "HARASSMENT" ? "SOS triggered from the app" : "Reported by the tourist", by: auto ? "TravelShield monitor" : u.fullName, at: ago(mins) },
                ...extra.map(([s, m, note]) => ({ status: s, note, by: "Ananya Rao", at: ago(m) })),
            ],
            notes: notes.map(([who, m, text]) => ({ by: who === "admin" ? "Ananya Rao" : u.fullName, role: who === "admin" ? "admin" : "tourist", text, at: ago(m) })),
            notified: [
                { channel: "sms", to: u.emergencyContact.phone, status: "demo", label: `Emergency contact (${u.emergencyContact.name})`, at: ago(mins) },
                { channel: "dashboard", status: "sent", label: "Control room dashboard", at: ago(mins) },
            ],
            acknowledgedAt: extra[0] ? ago(extra[0][1]) : undefined,
            resolvedAt: status === "RESOLVED" ? ago(extra[extra.length - 1][1]) : undefined,
            createdAt: ago(mins),
        });
    }
    for (const [uid, type, days, lat, lng] of HISTORY) {
        const u = users[uid];
        const mins = days * 1440 + 200;
        incidentDocs.push({
            code: incidentCode(), userId: uid, touristId: u.touristId, touristName: u.fullName, tripId: "", tripCode: "",
            type, typeLabel: meta[type].label, severity: meta[type].severity, message: "", latitude: lat, longitude: lng, accuracy: 25,
            zone: "", riskLevel: "MODERATE", riskScore: 40, source: "manual", status: "RESOLVED",
            timeline: [
                { status: "OPEN", note: "Reported by the tourist", by: u.fullName, at: ago(mins) },
                { status: "ACKNOWLEDGED", note: "Control room responded.", by: "Ananya Rao", at: ago(mins - 6) },
                { status: "RESOLVED", note: "Closed after follow-up.", by: "Ananya Rao", at: ago(mins - 90) },
            ],
            notes: [], notified: [{ channel: "dashboard", status: "sent", label: "Control room dashboard", at: ago(mins) }],
            acknowledgedAt: ago(mins - 6), resolvedAt: ago(mins - 90), createdAt: ago(mins),
        });
    }
    await store.insertMany("incidents", incidentDocs);

    // GPS trails, assessed by the same risk engine the live app uses
    for (const [uid, points] of Object.entries(TRAILS)) {
        let prev = null;
        let last = null;
        const docs = [];
        for (const [lat, lng, mins] of points) {
            const at = new Date(Date.now() - mins * MIN);
            const a = await risk.assess({ lat, lng, at, userId: uid, previous: prev });
            const doc = { userId: uid, latitude: lat, longitude: lng, accuracy: 12 + Math.round(Math.random() * 20), level: a.level, score: a.score, zone: a.zone, zoneType: a.zoneType, source: "gps", createdAt: at.toISOString() };
            docs.push(doc);
            prev = { latitude: lat, longitude: lng, createdAt: doc.createdAt };
            last = { latitude: lat, longitude: lng, accuracy: doc.accuracy, level: a.level, score: a.score, zone: a.zone, zoneType: a.zoneType, zoneId: a.zoneId, at: doc.createdAt, movedAt: doc.createdAt };
        }
        await store.insertMany("locations", docs);
        const patch = { lastLocation: last };
        if (uid === "usr_kenji") Object.assign(patch, { inactivityAlertAt: ago(20), lastCheckInAt: ago(400) });
        await store.update("users", uid, patch);
    }

    const N = [
        ["usr_admin", "CRITICAL: Harassment / threat - Sofia Martins", "SOS near Baga beach no-swim zone", "incident", 19, false],
        ["usr_admin", "Geo-fence: Arjun Reddy entered Begumpet Air Force Station", "RESTRICTED zone · auto incident raised", "geofence", 18, false],
        ["usr_admin", "Inactivity: Kenji Tanaka", "No movement for 62 min near Tank Bund lakefront", "inactivity", 20, false],
        ["usr_admin", "Lost / separated from group - Kenji Tanaka", "Separated from group near Tank Bund", "incident", 70, true],
        ["usr_priya", "Kenji Tanaka reported: Lost / separated", "Your trip member is near Tank Bund. The control room is coordinating.", "incident", 64, false],
        ["usr_priya", "Geo-fence alert: entered Charminar - Laad Bazaar crowd zone", "Very crowded market lanes. Pickpocket advisory; keep phones and wallets in front pockets.", "geofence", 38, false],
        ["usr_priya", "Weather advisory: Hyderabad", "Stay hydrated; carry water during outdoor sightseeing.", "advisory", 300, true],
        ["usr_priya", "Tourist Digital ID issued", "Recorded in the identity ledger", "identity", 9000, true],
    ];
    for (const [uid, title, body, kind, mins, read] of N) {
        const link = uid === "usr_admin" ? "/app/admin/incidents" : kind === "identity" ? "/app/identity" : "/app";
        await store.insert("notifications", { userId: uid, title, body, kind, link, read, createdAt: ago(mins) });
    }
    store.flushNow();
}

async function seedIfEmpty() {
    if ((await store.count("users")) > 0) return false;
    if (String(process.env.SEED_DEMO_DATA || "true") === "false") return false;
    await seed();
    console.log(`Sample data loaded. Demo logins (password ${DEMO_PASSWORD}): admin@travelshield.demo (control room), priya@travelshield.demo (tourist).`);
    return true;
}

module.exports = { seedIfEmpty, seed, DEMO_PASSWORD };

if (require.main === module) {
    require("dotenv").config({ path: require("path").join(__dirname, "..", ".env") });
    (async () => {
        await store.connect();
        if (process.argv.includes("--reset")) await store.clearAll();
        const done = await seedIfEmpty();
        console.log(done ? "Demo data ready." : "Data already present; run with --reset to start over.");
        store.flushNow();
        process.exit(0);
    })().catch((e) => {
        console.error(e);
        process.exit(1);
    });
}
