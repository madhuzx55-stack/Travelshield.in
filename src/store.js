/*
 * Data access layer. One API, two back-ends:
 *   - MongoDB through Mongoose when MONGODB_URI is set
 *   - a local JSON file store (data/travelshield.json) otherwise, so the app runs with no database server
 * Filters support plain equality plus $in, $ne, $gte, $lte; sort is a field name with optional '-'.
 */
const fs = require("fs");
const path = require("path");
const mongoose = require("mongoose");
const { buildModels, COLLECTIONS } = require("./models");
const { id: newId, now } = require("./util");

const DATA_DIR = path.join(__dirname, "..", "data");
const DATA_FILE = path.join(DATA_DIR, "travelshield.json");

let mode = "local";
let mem = null;
let models = null;
let flushTimer = null;

const emptyStore = () => Object.fromEntries(COLLECTIONS.map((c) => [c, []]));

function loadLocal() {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    try {
        mem = fs.existsSync(DATA_FILE) ? { ...emptyStore(), ...JSON.parse(fs.readFileSync(DATA_FILE, "utf8")) } : emptyStore();
    } catch (error) {
        console.warn("Data file could not be read, starting empty:", error.message);
        mem = emptyStore();
    }
}

function flushNow() {
    clearTimeout(flushTimer);
    flushTimer = null;
    const tmp = DATA_FILE + ".tmp";
    const text = JSON.stringify(mem);
    try {
        fs.writeFileSync(tmp, text);
        fs.renameSync(tmp, DATA_FILE);
    } catch {
        fs.writeFileSync(DATA_FILE, text); // e.g. antivirus holding the file on Windows
    }
}

function persist() {
    if (!flushTimer) flushTimer = setTimeout(flushNow, 80);
}

async function connect() {
    const uri = process.env.MONGODB_URI;
    if (uri) {
        try {
            await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 });
            models = buildModels();
            mode = "mongodb";
            console.log("MongoDB connected.");
            return mode;
        } catch (error) {
            console.error("MongoDB connection failed:", error.message);
            console.warn("Falling back to the local data file.");
        }
    }
    loadLocal();
    mode = "local";
    return mode;
}

const get = (obj, key) => key.split(".").reduce((o, k) => (o == null ? undefined : o[k]), obj);

function matches(doc, filter = {}) {
    for (const [key, cond] of Object.entries(filter)) {
        const val = get(doc, key);
        if (cond && typeof cond === "object" && !Array.isArray(cond)) {
            if ("$in" in cond && !(Array.isArray(val) ? val.some((v) => cond.$in.includes(v)) : cond.$in.includes(val))) return false;
            if ("$ne" in cond && val === cond.$ne) return false;
            if ("$gte" in cond && !(val >= cond.$gte)) return false;
            if ("$lte" in cond && !(val <= cond.$lte)) return false;
        } else if (Array.isArray(val)) {
            if (!val.includes(cond)) return false;
        } else if (val !== cond) {
            return false;
        }
    }
    return true;
}

function sorter(sort) {
    if (!sort) return null;
    const desc = sort.startsWith("-");
    const key = desc ? sort.slice(1) : sort;
    return (a, b) => {
        const x = get(a, key);
        const y = get(b, key);
        if (x === y) return 0;
        if (x == null) return 1;
        if (y == null) return -1;
        return (x < y ? -1 : 1) * (desc ? -1 : 1);
    };
}

const clean = (doc) => {
    if (!doc) return null;
    const { _id, ...rest } = doc; // eslint-disable-line no-unused-vars
    return rest;
};
const copy = (doc) => (doc ? JSON.parse(JSON.stringify(doc)) : null);

async function find(col, filter = {}, { sort = "-createdAt", limit = 0 } = {}) {
    if (mode === "mongodb") {
        let q = models[col].find(filter);
        if (sort) q = q.sort(sort);
        if (limit) q = q.limit(limit);
        return (await q.lean()).map(clean);
    }
    let rows = mem[col].filter((d) => matches(d, filter));
    const cmp = sorter(sort);
    if (cmp) rows = rows.slice().sort(cmp);
    if (limit) rows = rows.slice(0, limit);
    return rows.map(copy);
}

async function findOne(col, filter) {
    if (mode === "mongodb") return clean(await models[col].findOne(filter).lean());
    return copy(mem[col].find((d) => matches(d, filter)) || null);
}

const byId = (col, id) => findOne(col, { id });

async function insert(col, doc) {
    const record = { id: doc.id || newId(col.slice(0, 3) + "_"), createdAt: doc.createdAt || now(), ...doc };
    if (mode === "mongodb") {
        await models[col].create(record);
        return record;
    }
    mem[col].push(copy(record));
    persist();
    return record;
}

async function insertMany(col, docs) {
    const records = docs.map((doc) => ({ id: doc.id || newId(col.slice(0, 3) + "_"), createdAt: doc.createdAt || now(), ...doc }));
    if (mode === "mongodb") {
        if (records.length) await models[col].insertMany(records);
        return records;
    }
    mem[col].push(...copy(records));
    persist();
    return records;
}

async function update(col, id, patch) {
    if (mode === "mongodb") {
        return clean(await models[col].findOneAndUpdate({ id }, { $set: patch }, { new: true }).lean());
    }
    const row = mem[col].find((d) => d.id === id);
    if (!row) return null;
    Object.assign(row, copy(patch));
    persist();
    return copy(row);
}

async function remove(col, id) {
    if (mode === "mongodb") {
        await models[col].deleteOne({ id });
        return;
    }
    mem[col] = mem[col].filter((d) => d.id !== id);
    persist();
}

async function count(col, filter = {}) {
    if (mode === "mongodb") return models[col].countDocuments(filter);
    return mem[col].filter((d) => matches(d, filter)).length;
}

async function clearAll() {
    if (mode === "mongodb") {
        for (const col of COLLECTIONS) await models[col].deleteMany({});
        return;
    }
    mem = emptyStore();
    flushNow();
}

module.exports = {
    connect, find, findOne, byId, insert, insertMany, update, remove, count, clearAll, flushNow,
    mode: () => mode,
    DATA_DIR,
};
