const crypto = require("crypto");

const now = () => new Date().toISOString();

function id(prefix = "") {
    return prefix + crypto.randomBytes(8).toString("hex");
}

function touristId(date = new Date()) {
    return `TID-${date.toISOString().slice(0, 10).replace(/-/g, "")}-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
}

function tripCode() {
    return `TS-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
}

function incidentCode() {
    return `INC-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
}

const sha256 = (text) => crypto.createHash("sha256").update(String(text)).digest("hex");

/* Great-circle distance in metres */
function haversine(lat1, lng1, lat2, lng2) {
    const R = 6371000;
    const toRad = (d) => (d * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(a));
}

/* Aadhaar numbers carry a Verhoeff check digit; this rejects typos and made-up numbers */
const V_D = [
    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], [1, 2, 3, 4, 0, 6, 7, 8, 9, 5], [2, 3, 4, 0, 1, 7, 8, 9, 5, 6],
    [3, 4, 0, 1, 2, 8, 9, 5, 6, 7], [4, 0, 1, 2, 3, 9, 5, 6, 7, 8], [5, 9, 8, 7, 6, 0, 4, 3, 2, 1],
    [6, 5, 9, 8, 7, 1, 0, 4, 3, 2], [7, 6, 5, 9, 8, 2, 1, 0, 4, 3], [8, 7, 6, 5, 9, 3, 2, 1, 0, 4],
    [9, 8, 7, 6, 5, 4, 3, 2, 1, 0],
];
const V_P = [
    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], [1, 5, 7, 6, 2, 8, 3, 0, 9, 4], [5, 8, 0, 3, 7, 9, 6, 1, 4, 2],
    [8, 9, 1, 6, 0, 4, 3, 5, 2, 7], [9, 4, 5, 3, 1, 2, 6, 8, 7, 0], [4, 2, 8, 6, 5, 7, 3, 9, 0, 1],
    [2, 7, 9, 3, 8, 0, 6, 4, 1, 5], [7, 0, 4, 6, 9, 1, 3, 2, 5, 8],
];
const V_INV = [0, 4, 3, 2, 1, 5, 6, 7, 8, 9];

function verhoeffValid(num) {
    let c = 0;
    const digits = String(num).split("").reverse().map(Number);
    digits.forEach((d, i) => { c = V_D[c][V_P[i % 8][d]]; });
    return c === 0;
}

function verhoeffDigit(num) {
    let c = 0;
    const digits = (String(num) + "0").split("").reverse().map(Number);
    digits.forEach((d, i) => { c = V_D[c][V_P[i % 8][d]]; });
    return V_INV[c];
}

function validAadhaar(value) {
    const digits = String(value || "").replace(/\s|-/g, "");
    return /^[2-9]\d{11}$/.test(digits) && verhoeffValid(digits);
}

const maskAadhaar = (value) => `XXXX XXXX ${String(value).replace(/\s|-/g, "").slice(-4)}`;

function maskTail(value, keep = 4) {
    const s = String(value || "");
    if (s.length <= keep) return s;
    return "•".repeat(Math.min(6, s.length - keep)) + s.slice(-keep);
}

const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));

module.exports = {
    now, id, touristId, tripCode, incidentCode, sha256, haversine,
    verhoeffDigit, validAadhaar, maskAadhaar, maskTail, clamp,
};
