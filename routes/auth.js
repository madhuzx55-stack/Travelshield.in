/* User management: registration with email + phone OTP, login, identity verification (KYC) */
const express = require("express");
const bcrypt = require("bcryptjs");
const crypto = require("crypto");
const store = require("../src/store");
const notify = require("../src/notify");
const ledger = require("../src/ledger");
const { safeUser, tokenFor, auth, rateLimit } = require("../src/auth");
const { touristId, validAadhaar, maskAadhaar, sha256, now } = require("../src/util");

const router = express.Router();
const pending = new Map();
const OTP_TTL_MS = 10 * 60 * 1000;
const code6 = () => String(crypto.randomInt(100000, 1000000));
const demoCodes = (item) => {
    const ch = notify.channels();
    const out = {};
    if (ch.email === "demo") out.email = item.emailCode;
    if (ch.sms === "demo") out.phone = item.phoneCode;
    return Object.keys(out).length ? out : undefined;
};

/* Registration step 1: validate, send both codes */
router.post("/register-start", rateLimit(8, 60000), async (req, res) => {
    try {
        let { fullName, email, password, phone, role = "tourist", adminInviteCode } = req.body || {};
        fullName = String(fullName || "").trim();
        email = String(email || "").trim().toLowerCase();
        phone = String(phone || "").replace(/[\s-]/g, "");
        if (/^\d{10}$/.test(phone)) phone = "+91" + phone;
        if (!fullName || !email || !password || !phone) return res.status(400).json({ error: "Name, email, phone and password are required." });
        if (!/^\S+@\S+\.\S+$/.test(email)) return res.status(400).json({ error: "Enter a valid email address." });
        if (String(password).length < 8) return res.status(400).json({ error: "Use a password with at least 8 characters." });
        if (!/^\+[1-9]\d{7,14}$/.test(phone)) return res.status(400).json({ error: "Enter the phone number with country code, e.g. +919876543210." });
        if (!["tourist", "admin"].includes(role)) return res.status(400).json({ error: "Choose Tourist or Tourist Admin." });
        if (role === "admin" && (!process.env.ADMIN_INVITE_CODE || adminInviteCode !== process.env.ADMIN_INVITE_CODE)) {
            return res.status(403).json({ error: "A valid administrator invitation code is required." });
        }
        if (await store.findOne("users", { email })) return res.status(409).json({ error: "Email is already registered. Please sign in." });

        const item = {
            fullName, email, phone, role,
            passwordHash: await bcrypt.hash(String(password), 12),
            emailCode: code6(), phoneCode: code6(),
            emailVerified: false, expiresAt: Date.now() + OTP_TTL_MS, attempts: 0,
        };
        const delivery = [];
        delivery.push(await notify.sendEmail(email, "Your TravelShield verification code", `Your TravelShield email verification code is ${item.emailCode}. It expires in 10 minutes.`));
        delivery.push(await notify.startPhoneVerification(phone, item.phoneCode));
        const key = crypto.randomBytes(24).toString("hex");
        pending.set(key, item);
        console.log(`Verification codes for ${email}: email ${item.emailCode}, phone ${item.phoneCode}`);
        res.json({ message: "Verification codes sent to your email and phone.", verificationId: key, phone, delivery, demoCodes: demoCodes(item) });
    } catch (error) {
        console.error("register-start:", error.message);
        res.status(503).json({ error: "Could not send verification codes: " + error.message });
    }
});

function getPending(req, res) {
    const key = String(req.body?.verificationId || "");
    const item = pending.get(key);
    if (!item || item.expiresAt < Date.now()) {
        res.status(400).json({ error: "Verification expired. Start signup again." });
        return null;
    }
    if (++item.attempts > 10) {
        pending.delete(key);
        res.status(429).json({ error: "Too many attempts. Start signup again." });
        return null;
    }
    return { key, item };
}

router.post("/verify-email", (req, res) => {
    const p = getPending(req, res);
    if (!p) return;
    const code = String(req.body.code || "");
    if (!/^\d{6}$/.test(code) || !crypto.timingSafeEqual(Buffer.from(code), Buffer.from(p.item.emailCode))) {
        return res.status(400).json({ error: "Incorrect email verification code." });
    }
    p.item.emailVerified = true;
    res.json({ message: "Email verified. Now verify your phone." });
});

router.post("/verify-phone", async (req, res) => {
    try {
        const p = getPending(req, res);
        if (!p) return;
        const { item, key } = p;
        if (!item.emailVerified) return res.status(400).json({ error: "Verify your email first." });
        const ok = await notify.checkPhoneVerification(item.phone, String(req.body.code || ""), item.phoneCode);
        if (!ok) return res.status(400).json({ error: "Incorrect phone OTP. Please try again." });
        if (await store.findOne("users", { email: item.email })) {
            pending.delete(key);
            return res.status(409).json({ error: "Email is already registered. Please sign in." });
        }
        const user = await store.insert("users", {
            fullName: item.fullName, email: item.email, passwordHash: item.passwordHash, phone: item.phone, role: item.role,
            status: "active", emailVerified: true, phoneVerified: true, kycVerified: item.role === "admin",
            trackingEnabled: true, emergencyContact: { name: "", phone: "", relation: "" },
            orgName: item.role === "admin" ? "Tourist safety control room" : "",
        });
        pending.delete(key);
        await notify.notifyUser(user.id, {
            title: "Welcome to TravelShield",
            body: item.role === "admin" ? "Your control room account is ready." : "Complete identity verification to get your Tourist Digital ID.",
            kind: "info", link: item.role === "admin" ? "/app/admin" : "/complete-verification",
        });
        res.json({ message: "Email and phone verified. Your account is ready.", token: tokenFor(user), user: safeUser(user) });
    } catch (error) {
        console.error("verify-phone:", error.message);
        res.status(503).json({ error: error.message });
    }
});

router.post("/resend", rateLimit(6, 60000), async (req, res) => {
    const key = String(req.body?.verificationId || "");
    const item = pending.get(key);
    if (!item || item.expiresAt < Date.now()) return res.status(400).json({ error: "Verification expired. Start signup again." });
    const channel = req.body.channel === "phone" ? "phone" : "email";
    if (channel === "email") {
        item.emailCode = code6();
        item.emailVerified = false;
        await notify.sendEmail(item.email, "Your TravelShield verification code", `Your TravelShield email verification code is ${item.emailCode}.`);
    } else {
        item.phoneCode = code6();
        await notify.startPhoneVerification(item.phone, item.phoneCode);
    }
    item.expiresAt = Date.now() + OTP_TTL_MS;
    console.log(`New ${channel} code for ${item.email}: ${channel === "email" ? item.emailCode : item.phoneCode}`);
    res.json({ message: `A new ${channel} code was sent.`, demoCodes: demoCodes(item) });
});

router.post("/login", rateLimit(12, 60000), async (req, res) => {
    try {
        const email = String(req.body.email || "").trim().toLowerCase();
        const password = String(req.body.password || "");
        const user = await store.findOne("users", { email });
        if (!user || !(await bcrypt.compare(password, user.passwordHash))) return res.status(401).json({ error: "Invalid email or password." });
        if (!user.emailVerified || !user.phoneVerified) return res.status(403).json({ error: "Email and phone verification are required." });
        if (user.status === "suspended") return res.status(403).json({ error: "This account has been suspended. Contact the control room." });
        await store.update("users", user.id, { lastLoginAt: now() });
        res.json({ message: "Login successful", token: tokenFor(user), user: safeUser(user) });
    } catch (error) {
        console.error("login:", error.message);
        res.status(500).json({ error: "Login failed." });
    }
});

router.post("/logout", (req, res) => res.json({ ok: true }));

/* Complete Verification: full name, age, mobile, Aadhaar -> Tourist Digital ID + ledger block */
router.post("/complete-verification", auth, async (req, res) => {
    const user = req.account;
    let { fullName, age, mobile, aadhaar, nationality = "Indian", idType, idRef } = req.body || {};
    fullName = String(fullName || "").trim();
    age = Number(age);
    mobile = String(mobile || "").replace(/[\s-]/g, "");
    if (/^\d{10}$/.test(mobile)) mobile = "+91" + mobile;
    nationality = String(nationality || "").trim() || "Indian";
    const indian = nationality.toLowerCase() === "indian";
    if (fullName.length < 3) return res.status(400).json({ error: "Enter your full name as on your ID." });
    if (!Number.isFinite(age) || age < 5 || age > 110) return res.status(400).json({ error: "Enter a valid age." });
    if (!/^\+[1-9]\d{7,14}$/.test(mobile)) return res.status(400).json({ error: "Enter a valid mobile number." });
    const patch = { fullName, age, phone: mobile, nationality, kycVerified: true, kycAt: now() };
    if (indian) {
        const digits = String(aadhaar || "").replace(/\s|-/g, "");
        if (!validAadhaar(digits)) return res.status(400).json({ error: "This Aadhaar number is not valid. Check the 12 digits (the last digit is a checksum)." });
        const hash = sha256(digits + ":travelshield");
        const clash = await store.findOne("users", { aadhaarHash: hash });
        if (clash && clash.id !== user.id) return res.status(409).json({ error: "This Aadhaar number is already linked to another account." });
        Object.assign(patch, { aadhaarMasked: maskAadhaar(digits), aadhaarHash: hash, idType: "Aadhaar", idRef: maskAadhaar(digits) });
    } else {
        idRef = String(idRef || "").trim().toUpperCase();
        if (!/^[A-Z0-9]{6,12}$/.test(idRef)) return res.status(400).json({ error: "Enter a valid passport number." });
        Object.assign(patch, { idType: idType || "Passport", idRef, aadhaarMasked: "", aadhaarHash: "" });
    }
    const issued = !user.touristId;
    if (issued) patch.touristId = touristId();
    const updated = await store.update("users", user.id, patch);
    const block = await ledger.append(issued ? "ISSUED" : "UPDATED", updated);
    await notify.notifyUser(user.id, {
        title: issued ? "Tourist Digital ID issued" : "Digital ID updated",
        body: `${updated.touristId} · recorded in ledger block #${block.index}`,
        kind: "identity", link: "/app/identity",
    });
    res.json({ message: "Identity verified.", user: safeUser(updated), block });
});

module.exports = router;
