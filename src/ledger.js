/*
 * Digital identity ledger: a tamper-evident hash chain (blockchain-style, kept locally).
 * Each block stores the SHA-256 of the identity record and the hash of the previous block,
 * so editing any earlier identity breaks every hash after it. verifyChain() re-computes the chain.
 */
const store = require("./store");
const { sha256, now } = require("./util");

const GENESIS = "0".repeat(64);

function blockHash(b) {
    return sha256([b.index, b.timestamp, b.event, b.touristId, b.dataHash, b.prevHash].join("|"));
}

function identityPayload(user) {
    return {
        touristId: user.touristId,
        fullName: user.fullName,
        nationality: user.nationality || "",
        aadhaarHash: user.aadhaarHash || "",
        idType: user.idType || "",
        idRef: user.idRef || "",
        phone: user.phone,
    };
}

async function append(event, user) {
    const chain = await store.find("ledger", {}, { sort: "-index", limit: 1 });
    const last = chain[0];
    const block = {
        index: last ? last.index + 1 : 0,
        timestamp: now(),
        event,
        touristId: user.touristId,
        userId: user.id,
        dataHash: sha256(JSON.stringify(identityPayload(user))),
        prevHash: last ? last.hash : GENESIS,
    };
    block.hash = blockHash(block);
    return store.insert("ledger", { id: `blk_${block.index}`, ...block, createdAt: block.timestamp });
}

async function verifyChain() {
    const chain = await store.find("ledger", {}, { sort: "index" });
    let prev = GENESIS;
    for (const b of chain) {
        if (b.prevHash !== prev || blockHash(b) !== b.hash) {
            return { valid: false, length: chain.length, brokenAt: b.index };
        }
        prev = b.hash;
    }
    return { valid: true, length: chain.length, head: prev };
}

async function latestFor(touristId) {
    const rows = await store.find("ledger", { touristId }, { sort: "-index", limit: 1 });
    return rows[0] || null;
}

/* Does the stored identity still match what was written to the ledger? */
async function recordIntact(user) {
    const b = await latestFor(user.touristId);
    if (!b) return false;
    return b.dataHash === sha256(JSON.stringify(identityPayload(user)));
}

module.exports = { append, verifyChain, latestFor, recordIntact };
