# Travelshield.in
AI-Powered Smart Tourist Safety System with secure authentication, trip planning, location tracking, and incident reporting.
[README.md](https://github.com/user-attachments/files/36261252/README.md)
# TravelShield: AI-Driven Smart Tourist Safety and Emergency Response System

TravelShield is a web-based tourist safety platform. It brings trip planning, a verified digital tourist identity, live GPS location tracking with geo-fencing, explainable risk assessment, SOS and incident reporting, nearby assistance and a control-room dashboard into one application.

## Modules

| Module | What it does |
|---|---|
| **User management** | Registration with email OTP and phone OTP, login (JWT, bcrypt-hashed passwords), Tourist and Tourist Admin roles (admin needs an invitation code), "Complete Verification" with full name, age, mobile and Aadhaar (Verhoeff checksum) or passport. |
| **Overview** | Live risk level and score, trip status, open incidents, location updates, live geo-fencing map with your path, "Why this risk level?" factor breakdown, risk distribution chart, destination weather and advisories, recent alerts, emergency numbers. |
| **Plan Safe Trip** | Destination search (OpenStreetMap), dates, travellers, nationality, ID reference, emergency contact, accommodation. Each trip gets a Trip ID (e.g. `TS-4F7A21`); group members join with it. Tracking is active while the trip is active. Destination preview shows a photo, summary, known risk zones and weather. |
| **Digital Identity** | Tourist Digital ID (`TID-YYYYMMDD-XXXXXXXX`) with a QR code, flip side with emergency and medical information, print option. The QR opens a signed public verification page for police, hotels and responders. |
| **Identity ledger** | Every issued or updated identity is written to a tamper-evident SHA-256 hash chain (blockchain-style ledger, stored locally). Only a fingerprint of the identity is stored; Aadhaar numbers are kept masked and hashed. |
| **Incident Center** | One-tap Emergency SOS with a cancellable countdown, incident reports (medical, accident, harassment, theft, lost, other) with time, status and GPS location, status timeline, alert log and a message thread with the control room. |
| **Geo-fencing & risk assessment** | Risk zones (Restricted, High, Moderate, Safe) checked on every location update. A rule-based weighted risk engine scores 0–100 from zone containment, proximity to a zone, time of day, recent incidents nearby and unusual movement, and returns each factor with its reason. Entering a zone raises alerts; entering a restricted zone raises an automatic incident. |
| **Inactivity monitoring** | During an active trip, no movement for a configurable time triggers an "Are you safe?" check-in for the tourist and an alert in the control room. |
| **Nearby Assistance** | Police stations, hospitals, pharmacies, accommodation, safe zones and transport hubs around you (OpenStreetMap), with driving and walking routes (OSRM), turn-by-turn steps and Google Maps links. |
| **Communication & alerts** | Live push to open browsers (Server-Sent Events), in-app notifications, email (SMTP) and SMS (Twilio Verify, Twilio SMS or Fast2SMS) when configured. Without email/SMS credentials the app runs in demo delivery mode and shows codes on screen. |
| **Admin Overview (control room)** | Registered tourists, open incidents, GPS records, tourists at high risk, average response time, live tourist map, incident trends, incidents by type, recent monitored locations. |
| **Administration** | Incident board (acknowledge, dispatch, resolve, message), tourist records with location trail, account suspension and messages, risk zone management on a map with advisory broadcasts, GPS records, CSV reports, monitoring settings and the identity ledger. |

## Technology

- **Server:** Node.js, Express.js, JSON Web Tokens, bcryptjs, nodemailer, qrcode
- **Database:** MongoDB with Mongoose when `MONGODB_URI` is set; otherwise a built-in local data file (`server/data/travelshield.json`)
- **Web interface:** HTML, CSS and JavaScript built with React, Vite and Tailwind CSS (prebuilt into `server/public`)
- **Maps and location:** browser Geolocation API, MapLibre GL with OpenFreeMap tiles (OpenStreetMap data), Nominatim place search, OSRM routing
- **Weather:** Open-Meteo
- No paid API keys are required.

## Folder structure

```
server/
  server.js            Express app, public endpoints, startup
  routes/auth.js       registration, OTP verification, login, complete verification
  routes/app.js        tourist API: profile, overview, trips, locations, risk, incidents, identity, nearby, notifications, live stream
  routes/admin.js      control-room API: overview, tourists, incidents, GPS records, zones, settings, reports, ledger
  src/store.js         data layer (MongoDB or local file)
  src/models.js        Mongoose schemas (User, Trip, Incident, Location, RiskZone, ...)
  src/risk.js          risk assessment engine
  src/safety.js        location processing, geo-fence events, incidents, inactivity monitor
  src/ledger.js        identity hash chain
  src/notify.js        live push, notifications, email and SMS
  src/geo.js           place search, nearby places, routes, weather
  src/seed.js          sample data
  public/              built web interface
client/                web interface source (React)
```

## Running

1. Install Node.js 18 or newer.
2. `setup.bat` installs the server packages.
3. `run.bat` starts the server and opens `http://localhost:5000`.
4. `reset-demo.bat` reloads the sample data with fresh dates.

Configuration is in `server/.env` (port, MongoDB connection string, admin invitation code, SMTP and SMS settings).

Sample accounts (password `Demo@1234`): `priya@travelshield.demo` and `emma@travelshield.demo` (tourists), `admin@travelshield.demo` (control room). Sample risk zones cover Hyderabad, Goa and Manali.

## Main API endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/api/auth/register-start`, `/verify-email`, `/verify-phone` | Registration with OTP |
| POST | `/api/auth/login` | Login |
| POST | `/api/auth/complete-verification` | Identity verification, Tourist ID issue |
| GET | `/api/overview` | Dashboard data |
| GET/POST | `/api/trips`, `/api/trips/join` | Trips and Trip ID join |
| POST | `/api/locations` | GPS update with risk assessment and geo-fence events |
| GET | `/api/risk` | Risk assessment for a point |
| GET/POST | `/api/incidents` | Incident history and SOS / reports |
| GET | `/api/identity` | Digital ID with QR and ledger block |
| GET | `/api/public/verify/:touristId` | QR verification |
| GET | `/api/nearby`, `/api/route`, `/api/weather` | Nearby assistance, routes, weather |
| GET | `/api/stream` | Live alerts (Server-Sent Events) |
| GET | `/api/admin/overview`, `/tourists`, `/incidents`, `/locations`, `/zones`, `/ledger` | Control room |
| GET | `/api/admin/reports/{incidents,tourists,locations}.csv` | Reports |
