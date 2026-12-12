/*
 * Communication and alerts:
 *   - live push to open browsers (Server-Sent Events)
 *   - stored in-app notifications
 *   - email (SMTP via nodemailer) and SMS (Twilio Verify / Twilio SMS / Fast2SMS) when configured in .env
 * Without SMTP / SMS keys the app runs in demo delivery mode: codes and alerts are shown on screen
 * and printed in the server window instead of being sent.
 */
const nodemailer = require("nodemailer");
const store = require("./store");

/* ---------------- live push (SSE) ---------------- */
const clients = new Map(); // userId -> Set(res)

function attach(userId, role, res) {
    if (!clients.has(userId)) clients.set(userId, new Set());
    const entry = { res, role };
    clients.get(userId).add(entry);
    return () => {
        const set = clients.get(userId);
        if (!set) return;
        set.delete(entry);
        if (!set.size) clients.delete(userId);
    };
}

function push(userIds, event, data) {
    const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
    for (const uid of userIds) {
        for (const { res } of clients.get(uid) || []) {
            try { res.write(payload); } catch { /* closed */ }
        }
    }
}

function pushAdmins(event, data) {
    for (const [uid, set] of clients) {
        for (const { res, role } of set) {
            if (role === "admin") {
                try { res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`); } catch { /* closed */ }
            }
        }
        void uid;
    }
}

const onlineCount = () => clients.size;

/* ---------------- in-app notifications ---------------- */
async function notifyUser(userId, { title, body = "", kind = "info", link = "" }) {
    const n = await store.insert("notifications", { userId, title, body, kind, link, read: false });
    push([userId], "notification", n);
    return n;
}

async function notifyAdmins(payload) {
    const admins = await store.find("users", { role: "admin" }, { sort: null });
    const out = [];
    for (const a of admins) out.push(await notifyUser(a.id, payload));
    return out;
}

/* ---------------- delivery channels ---------------- */
const emailConfigured = () => !!(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
const twilioVerifyConfigured = () => !!(process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_VERIFY_SERVICE_SID);
const twilioSmsConfigured = () => !!(process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_FROM);
const fast2smsConfigured = () => !!process.env.FAST2SMS_API_KEY;
const smsConfigured = () => twilioSmsConfigured() || fast2smsConfigured();

let transporter = null;
function emailTransport() {
    if (!transporter) {
        transporter = nodemailer.createTransport({
            host: process.env.SMTP_HOST,
            port: Number(process.env.SMTP_PORT || 587),
            secure: String(process.env.SMTP_SECURE || "false") === "true",
            auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
        });
    }
    return transporter;
}

async function sendEmail(to, subject, text) {
    if (!emailConfigured()) {
        console.log(`[demo email] to ${to}: ${subject} - ${text}`);
        return { channel: "email", to, status: "demo" };
    }
    await emailTransport().sendMail({ from: process.env.EMAIL_FROM || process.env.SMTP_USER, to, subject, text });
    return { channel: "email", to, status: "sent" };
}

const basicAuth = () => "Basic " + Buffer.from(`${process.env.TWILIO_ACCOUNT_SID}:${process.env.TWILIO_AUTH_TOKEN}`).toString("base64");

async function twilioPost(url, form) {
    const r = await fetch(url, {
        method: "POST",
        headers: { Authorization: basicAuth(), "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams(form),
        signal: AbortSignal.timeout(15000),
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(data.message || `Twilio error ${r.status}`);
    return data;
}

async function sendSms(to, text) {
    try {
        if (twilioSmsConfigured()) {
            await twilioPost(`https://api.twilio.com/2010-04-01/Accounts/${process.env.TWILIO_ACCOUNT_SID}/Messages.json`, {
                To: to, From: process.env.TWILIO_FROM, Body: text,
            });
            return { channel: "sms", provider: "twilio", to, status: "sent" };
        }
        if (fast2smsConfigured() && /^\+91\d{10}$/.test(to)) {
            const r = await fetch("https://www.fast2sms.com/dev/bulkV2", {
                method: "POST",
                headers: { authorization: process.env.FAST2SMS_API_KEY, "Content-Type": "application/json" },
                body: JSON.stringify({ route: "q", message: text, numbers: to.slice(3) }),
                signal: AbortSignal.timeout(15000),
            });
            const data = await r.json().catch(() => ({}));
            if (!data.return) throw new Error(data.message || "Fast2SMS rejected the message");
            return { channel: "sms", provider: "fast2sms", to, status: "sent" };
        }
    } catch (error) {
        console.warn("SMS failed:", error.message);
        return { channel: "sms", to, status: "failed", error: error.message };
    }
    console.log(`[demo sms] to ${to}: ${text}`);
    return { channel: "sms", to, status: "demo" };
}

/* phone OTP: Twilio Verify when configured, otherwise our own code over SMS (or demo) */
async function startPhoneVerification(phone, code) {
    if (twilioVerifyConfigured()) {
        await twilioPost(`https://verify.twilio.com/v2/Services/${process.env.TWILIO_VERIFY_SERVICE_SID}/Verifications`, { To: phone, Channel: "sms" });
        return { channel: "sms", provider: "twilio-verify", status: "sent" };
    }
    return sendSms(phone, `Your TravelShield phone verification code is ${code}. It expires in 10 minutes.`);
}

async function checkPhoneVerification(phone, code, expected) {
    if (twilioVerifyConfigured()) {
        const r = await twilioPost(`https://verify.twilio.com/v2/Services/${process.env.TWILIO_VERIFY_SERVICE_SID}/VerificationCheck`, { To: phone, Code: code });
        return r.status === "approved";
    }
    return String(code) === String(expected);
}

function channels() {
    return {
        email: emailConfigured() ? "smtp" : "demo",
        sms: twilioVerifyConfigured() ? "twilio-verify" : twilioSmsConfigured() ? "twilio" : fast2smsConfigured() ? "fast2sms" : "demo",
    };
}

module.exports = {
    attach, push, pushAdmins, onlineCount, notifyUser, notifyAdmins,
    sendEmail, sendSms, startPhoneVerification, checkPhoneVerification,
    emailConfigured, smsConfigured, twilioVerifyConfigured, channels,
};
