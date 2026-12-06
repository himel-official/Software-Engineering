const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const multer = require("multer");
const path = require("path");
const rateLimit = require("express-rate-limit");

const db = require("../db");
const { ID_DIR } = require("../config");
const storage = require("../storage");
const { encrypt, decrypt, encryptBuffer, blindIndex } = require("../crypto");
const { logAdmin } = require("../audit");
const { clientIp } = require("../ip");
const { COOKIE, investigatorInfo, requireLogin } = require("../middleware/auth");
const { avatarUrl } = require("../avatar");
const { sendMail, configured: mailConfigured, APP_URL } = require("../mailer");
const v = require("../validate");
const { USERNAME_RE, EMAIL_RE } = v;

const router = express.Router();

// Max 20 login/register attempts per 15 minutes per visitor (kept in memory only)
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many attempts, please try again later" },
});

// ---------- helpers ----------
async function startSession(res, user) {
  const hours = user.role === "admin" ? 2 : 8; // admins get shorter sessions
  const sid = crypto.randomUUID();
  const now = Date.now();
  await db.run("INSERT INTO sessions (id, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)", [
    sid,
    user.id,
    new Date(now).toISOString(),
    new Date(now + hours * 3600 * 1000).toISOString(),
  ]);
  const token = jwt.sign({ sid }, process.env.JWT_SECRET, { expiresIn: `${hours}h` });
  res.cookie(COOKIE, token, {
    httpOnly: true, // JavaScript in the page cannot read this cookie
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
    maxAge: hours * 3600 * 1000,
    path: "/",
  });
}

async function publicUser(u) {
  const out = { id: u.id, username: u.username, email: u.email, role: u.role, createdAt: u.created_at, emailVerified: !!u.email_verified, avatar: avatarUrl(u.id, u.avatar_file) };
  if (u.role === "investigator") out.investigator = await investigatorInfo(u.id);
  return out;
}

const hashToken = (token) => crypto.createHash("sha256").update(String(token)).digest("hex");
const devAuthLinks = () => process.env.NODE_ENV !== "production" && !mailConfigured();

async function createAuthToken(userId, purpose, hours) {
  const token = crypto.randomBytes(32).toString("hex");
  await db.run("DELETE FROM auth_tokens WHERE user_id = ? AND purpose = ? AND used_at IS NULL", [userId, purpose]);
  await db.run("INSERT INTO auth_tokens (user_id, purpose, token_hash, expires_at) VALUES (?, ?, ?, ?)", [
    userId, purpose, hashToken(token), new Date(Date.now() + hours * 3600 * 1000).toISOString(),
  ]);
  return token;
}

async function readAuthToken(token, purpose) {
  if (typeof token !== "string" || token.length < 20 || token.length > 200) return null;
  const row = await db.get(
    "SELECT * FROM auth_tokens WHERE token_hash = ? AND purpose = ? AND used_at IS NULL AND expires_at > ?",
    [hashToken(token), purpose, new Date().toISOString()]
  );
  return row || null;
}

async function sendVerification(user) {
  const token = await createAuthToken(user.id, "verify_email", 48);
  const link = `${APP_URL}/verify-email?token=${encodeURIComponent(token)}`;
  await sendMail({
    to: user.email,
    subject: "Verify your SafeVoice email",
    text: `Hello ${user.username},\n\nVerify your SafeVoice email address by opening this link:\n\n${link}\n\nThis link expires in 48 hours. If you did not create a SafeVoice account, you can ignore this email.`,
  });
  return devAuthLinks() ? link : null;
}

async function sendPasswordReset(user) {
  const token = await createAuthToken(user.id, "reset_password", 1);
  const link = `${APP_URL}/reset-password?token=${encodeURIComponent(token)}`;
  await sendMail({
    to: user.email,
    subject: "Reset your SafeVoice password",
    text: `Hello ${user.username},\n\nReset your SafeVoice password by opening this link:\n\n${link}\n\nThis link expires in 1 hour. If you did not ask for this, you can ignore the email.`,
  });
  return devAuthLinks() ? link : null;
}

function dbError(e, res) {
  // 23505 = PostgreSQL "unique violation"; e.constraint says which rule was broken
  if (e.code === "23505") {
    if (e.constraint === "users_nid_hash_key") return res.status(409).json({ error: "An account with this NID already exists" });
    if (e.constraint === "users_email_key") return res.status(409).json({ error: "That email is already registered" });
  }
  console.error(e);
  return res.status(500).json({ error: "Server error" });
}

// Check the first bytes of the file so a renamed .exe can't be uploaded as "ID card"
function detectType(buf) {
  if (buf.length > 4 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (buf.length > 4 && buf.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]))) return "image/png";
  if (buf.length > 4 && buf.subarray(0, 4).toString() === "%PDF") return "application/pdf";
  return null;
}

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024, files: 1 } });
function uploadIdCard(req, res, next) {
  upload.single("idCard")(req, res, (err) => {
    if (err) {
      const msg = err.code === "LIMIT_FILE_SIZE" ? "ID card file must be under 5 MB" : "File upload failed";
      return res.status(400).json({ error: msg });
    }
    next();
  });
}

// ---------- register: regular user / crime reporter ----------
router.post("/register", authLimiter, async (req, res) => {
  const problem = v.validateAccount(req.body);
  if (problem) return res.status(400).json({ error: problem });
  try {
    const nid = v.cleanNid(req.body.nid);
    const hash = await bcrypt.hash(req.body.password, 12);
    const id = await db.insert(
      "INSERT INTO users (username, email, password_hash, role, nid_enc, nid_hash, email_verified) VALUES (?, ?, ?, 'user', ?, ?, 0)",
      [req.body.username.trim(), req.body.email.trim().toLowerCase(), hash, encrypt(nid), blindIndex(nid)]
    );
    const user = await db.get("SELECT * FROM users WHERE id = ?", [id]);
    await startSession(res, user);
    const devVerifyUrl = await sendVerification(user).catch(() => null);
    res.status(201).json({ user: await publicUser(user), ...(devVerifyUrl ? { devVerifyUrl } : {}) });
  } catch (e) {
    dbError(e, res);
  }
});

// ---------- register: investigator (police / journalist) ----------
router.post("/register-investigator", authLimiter, uploadIdCard, async (req, res) => {
  const b = req.body;
  const problem = v.validateAccount(b);
  if (problem) return res.status(400).json({ error: problem });

  const fullName = v.text(b.fullName, 3, 100);
  const organization = v.text(b.organization, 2, 150);
  const jobTitle = v.text(b.jobTitle, 2, 100);
  const workIdNumber = v.text(b.workIdNumber || "", 0, 60) ?? "";
  const about = v.text(b.about || "", 0, 500) ?? "";
  if (!["police", "journalist"].includes(b.jobType)) return res.status(400).json({ error: "Choose Police or Journalist" });
  if (!fullName || !organization || !jobTitle) {
    return res.status(400).json({ error: "Full name, organization and job title are required" });
  }
  if (!req.file) return res.status(400).json({ error: "Please upload a photo or scan of your ID card" });
  const mime = detectType(req.file.buffer);
  if (!mime) return res.status(400).json({ error: "ID card must be a JPG, PNG or PDF file" });

  // Save the ID card ENCRYPTED in the private Supabase Storage bucket under a random name
  const fileName = crypto.randomBytes(24).toString("hex") + ".enc";
  await storage.save(ID_DIR, fileName, encryptBuffer(req.file.buffer), "application/octet-stream");

  try {
    const nid = v.cleanNid(b.nid);
    const hash = await bcrypt.hash(b.password, 12);
    const details = encrypt(JSON.stringify({ fullName, organization, jobTitle, workIdNumber, about }));

    const userId = await db.tx(async (t) => {
      const id = await t.insert(
        "INSERT INTO users (username, email, password_hash, role, nid_enc, nid_hash, email_verified) VALUES (?, ?, ?, 'investigator', ?, ?, 0)",
        [b.username.trim(), b.email.trim().toLowerCase(), hash, encrypt(nid), blindIndex(nid)]
      );
      await t.run("INSERT INTO investigator_profiles (user_id, job_type, details_enc, id_card_file, id_card_mime) VALUES (?, ?, ?, ?, ?)", [
        id,
        b.jobType,
        details,
        fileName,
        mime,
      ]);
      return id;
    });
    const user = await db.get("SELECT * FROM users WHERE id = ?", [userId]);
    await startSession(res, user);
    const devVerifyUrl = await sendVerification(user).catch(() => null);
    res.status(201).json({ user: await publicUser(user), ...(devVerifyUrl ? { devVerifyUrl } : {}) });
  } catch (e) {
    await storage.remove(ID_DIR, fileName); // registration failed: remove the saved file
    dbError(e, res);
  }
});

// ---------- login ----------
const DUMMY_HASH = bcrypt.hashSync("not-a-real-password", 12);

// Log in with email. Usernames are NOT unique, so a username only works when exactly one account uses it.
router.post("/login", authLimiter, async (req, res) => {
  const body = req.body || {};
  const identifier = body.identifier ?? body.email;
  const password = body.password;
  if (typeof identifier !== "string" || typeof password !== "string") {
    return res.status(400).json({ error: "Username/email and password are required" });
  }

  let u = null;
  const id = identifier.trim();
  if (id.includes("@")) {
    u = await db.get("SELECT * FROM users WHERE lower(email) = ?", [id.toLowerCase()]);
  } else {
    const matches = await db.all("SELECT * FROM users WHERE lower(username) = ? LIMIT 2", [id.toLowerCase()]);
    if (matches.length > 1) {
      return res.status(409).json({ error: "That username is used by more than one account. Please log in with your email." });
    }
    u = matches[0] || null;
  }

  // Always run a password check, even for unknown users, so response time doesn't reveal which accounts exist
  const ok = await bcrypt.compare(password, u ? u.password_hash : DUMMY_HASH);

  if (!u || !ok) {
    if (u && u.role === "admin") {
      await logAdmin({ admin: u, action: "ADMIN_LOGIN_FAILED", message: `Failed login attempt for ${u.username}`, ip: clientIp(req) });
    }
    return res.status(401).json({ error: "Wrong username/email or password" });
  }
  if (!u.is_active) return res.status(403).json({ error: "This account has been disabled" });

  await db.run("UPDATE users SET last_login_at = ? WHERE id = ?", [new Date().toISOString(), u.id]);
  await startSession(res, u);
  if (u.role === "admin") {
    await logAdmin({ admin: u, action: "ADMIN_LOGIN", message: `${u.username} logged in`, ip: clientIp(req) });
  }
  res.json({ user: await publicUser(u) });
});

// ---------- logout ----------
router.post("/logout", async (req, res) => {
  if (req.user) {
    await db.run("UPDATE sessions SET ended_at = ? WHERE id = ?", [new Date().toISOString(), req.sessionId]);
    if (req.user.role === "admin") {
      await logAdmin({ admin: req.user, action: "ADMIN_LOGOUT", message: `${req.user.username} logged out`, ip: clientIp(req) });
    }
  }
  res.clearCookie(COOKIE, { path: "/" });
  res.json({ ok: true });
});

// ---------- update profile ----------
router.patch("/profile", requireLogin, async (req, res) => {
  const username = String((req.body && req.body.username) || "").trim();
  const email = String((req.body && req.body.email) || "").trim().toLowerCase();
  if (!USERNAME_RE.test(username)) return res.status(400).json({ error: "Username must be 3-20 letters, numbers or underscores" });
  if (/^admin/i.test(username) && username.toLowerCase() !== String(req.user.username).toLowerCase()) {
    return res.status(400).json({ error: "That username is reserved" });
  }
  if (!EMAIL_RE.test(email) || email.length > 120) return res.status(400).json({ error: "Please enter a valid email" });

  try {
    const emailChanged = String(req.user.email).toLowerCase() !== email;
    if (emailChanged) {
      await db.run("UPDATE users SET username = ?, email = ?, email_verified = 0 WHERE id = ?", [username, email, req.user.id]);
    } else {
      await db.run("UPDATE users SET username = ?, email = ? WHERE id = ?", [username, email, req.user.id]);
    }
    const u = await db.get("SELECT * FROM users WHERE id = ?", [req.user.id]);
    if (u.role === "admin") {
      await logAdmin({
        admin: u, action: "ADMIN_PROFILE_UPDATED", target: { type: "user", id: u.id, username: u.username },
        message: `${u.username} updated their admin account details`, ip: clientIp(req),
      });
    }
    const devVerifyUrl = emailChanged ? await sendVerification(u).catch(() => null) : null;
    res.json({ user: await publicUser(u), ...(devVerifyUrl ? { devVerifyUrl } : {}) });
  } catch (e) {
    dbError(e, res);
  }
});

// ---------- change password ----------
router.post("/change-password", requireLogin, async (req, res) => {
  const currentPassword = String((req.body && req.body.currentPassword) || "");
  const newPassword = String((req.body && req.body.newPassword) || "");
  if (!currentPassword) return res.status(400).json({ error: "Enter your current password" });
  if (newPassword.length < 10) return res.status(400).json({ error: "New password must be at least 10 characters" });
  if (Buffer.byteLength(newPassword) > 72) return res.status(400).json({ error: "New password is too long (max 72 characters)" });
  if (newPassword === currentPassword) return res.status(400).json({ error: "New password must be different from the current one" });

  const row = await db.get("SELECT password_hash FROM users WHERE id = ?", [req.user.id]);
  if (!row || !(await bcrypt.compare(currentPassword, row.password_hash))) {
    return res.status(403).json({ error: "Current password is wrong" });
  }

  const hash = await bcrypt.hash(newPassword, 12);
  await db.run("UPDATE users SET password_hash = ?, password_changed_at = ? WHERE id = ?", [hash, new Date().toISOString(), req.user.id]);
  // Keep this device signed in, end every other session.
  await db.run("UPDATE sessions SET ended_at = ? WHERE user_id = ? AND ended_at IS NULL AND id <> ?", [
    new Date().toISOString(), req.user.id, req.sessionId,
  ]);
  if (req.user.role === "admin") {
    await logAdmin({ admin: req.user, action: "ADMIN_PASSWORD_CHANGED", message: `${req.user.username} changed their admin password`, ip: clientIp(req) });
  }
  res.json({ ok: true });
});

// ---------- sign out other devices ----------
router.post("/logout-others", requireLogin, async (req, res) => {
  await db.run("UPDATE sessions SET ended_at = ? WHERE user_id = ? AND ended_at IS NULL AND id <> ?", [
    new Date().toISOString(), req.user.id, req.sessionId,
  ]);
  res.json({ ok: true });
});

// ---------- forgot password ----------
router.post("/forgot-password", authLimiter, async (req, res) => {
  const email = String((req.body && req.body.email) || "").trim().toLowerCase();
  if (!EMAIL_RE.test(email)) return res.status(400).json({ error: "Please enter a valid email" });
  const u = await db.get("SELECT * FROM users WHERE lower(email) = ? AND is_active = 1", [email]);
  let devResetUrl = null;
  if (u) devResetUrl = await sendPasswordReset(u).catch(() => null);
  res.json({
    ok: true,
    message: "If an account uses that email, a password reset link has been sent.",
    ...(devResetUrl ? { devResetUrl } : {}),
  });
});

// ---------- reset password ----------
router.post("/reset-password", authLimiter, async (req, res) => {
  const token = String((req.body && req.body.token) || "");
  const newPassword = String((req.body && req.body.newPassword) || "");
  if (newPassword.length < 10) return res.status(400).json({ error: "New password must be at least 10 characters" });
  if (Buffer.byteLength(newPassword) > 72) return res.status(400).json({ error: "New password is too long (max 72 characters)" });
  const t = await readAuthToken(token, "reset_password");
  if (!t) return res.status(400).json({ error: "This reset link is invalid or has expired" });
  const u = await db.get("SELECT * FROM users WHERE id = ? AND is_active = 1", [t.user_id]);
  if (!u) return res.status(400).json({ error: "This reset link is invalid or has expired" });

  const hash = await bcrypt.hash(newPassword, 12);
  const now = new Date().toISOString();
  await db.run("UPDATE users SET password_hash = ?, password_changed_at = ?, email_verified = 1 WHERE id = ?", [hash, now, u.id]);
  await db.run("UPDATE auth_tokens SET used_at = ? WHERE user_id = ? AND purpose = 'reset_password' AND used_at IS NULL", [now, u.id]);
  await db.run("UPDATE sessions SET ended_at = ? WHERE user_id = ? AND ended_at IS NULL", [now, u.id]);
  if (u.role === "admin") {
    await logAdmin({ admin: u, action: "ADMIN_PASSWORD_RESET", message: `${u.username} reset their admin password by email`, ip: clientIp(req) });
  }
  res.json({ ok: true });
});

// ---------- verify email ----------
router.post("/verify-email", authLimiter, async (req, res) => {
  const token = String((req.body && req.body.token) || "");
  const t = await readAuthToken(token, "verify_email");
  if (!t) return res.status(400).json({ error: "This verification link is invalid or has expired" });
  const now = new Date().toISOString();
  await db.run("UPDATE users SET email_verified = 1 WHERE id = ?", [t.user_id]);
  await db.run("UPDATE auth_tokens SET used_at = ? WHERE id = ?", [now, t.id]);
  res.json({ ok: true });
});

router.post("/resend-verification", requireLogin, async (req, res) => {
  const u = await db.get("SELECT * FROM users WHERE id = ?", [req.user.id]);
  if (u.email_verified) return res.json({ ok: true, alreadyVerified: true });
  const devVerifyUrl = await sendVerification(u).catch(() => null);
  res.json({ ok: true, ...(devVerifyUrl ? { devVerifyUrl } : {}) });
});

// ---------- security status ----------
router.get("/security", requireLogin, async (req, res) => {
  const u = await db.get("SELECT created_at, email_verified, password_changed_at, last_login_at, nid_enc FROM users WHERE id = ?", [req.user.id]);
  const rows = await db.all(
    "SELECT id, created_at, expires_at FROM sessions WHERE user_id = ? AND ended_at IS NULL AND expires_at > ? ORDER BY created_at DESC",
    [req.user.id, new Date().toISOString()]
  );
  const sessions = rows.map((s) => ({ createdAt: s.created_at, expiresAt: s.expires_at, current: s.id === req.sessionId }));
  res.json({
    emailVerified: !!u.email_verified,
    createdAt: u.created_at,
    passwordChangedAt: u.password_changed_at,
    lastLoginAt: u.last_login_at,
    activeSessions: sessions.length,
    hasNid: !!u.nid_enc,
    sessions,
  });
});

// ---------- download my data ----------
router.get("/export", requireLogin, async (req, res) => {
  const u = await db.get("SELECT * FROM users WHERE id = ?", [req.user.id]);
  const account = {
    id: u.id, username: u.username, email: u.email, role: u.role,
    emailVerified: !!u.email_verified, avatar: avatarUrl(u.id, u.avatar_file),
    createdAt: u.created_at, passwordChangedAt: u.password_changed_at, lastLoginAt: u.last_login_at,
  };

  let investigator = null;
  if (u.role === "investigator") {
    const p = await db.get("SELECT * FROM investigator_profiles WHERE user_id = ?", [u.id]);
    if (p) {
      let details = {};
      try { details = JSON.parse(decrypt(p.details_enc)); } catch { /* ignore */ }
      investigator = { jobType: p.job_type, status: p.status, verifiedAt: p.verified_at, bio: p.bio, ...details };
    }
  }

  const reports = await db.all("SELECT id, type, description, lat, lng, occurred_at, created_at, status, is_public FROM reports WHERE user_id = ? ORDER BY id", [u.id]);
  const reportIds = reports.map((r) => r.id);
  const reportFiles = {};
  if (reportIds.length) {
    const rows = await db.all(`SELECT id, report_id, mime, size FROM report_files WHERE report_id IN (${reportIds.map(() => "?").join(",")})`, reportIds);
    for (const f of rows) (reportFiles[f.report_id] ||= []).push({ id: f.id, mime: f.mime, size: f.size });
  }

  const threads = await db.all(
    `SELECT t.id, t.report_id, t.created_at, r.type, iu.username AS investigator_username, ru.username AS reporter_username
     FROM chat_threads t JOIN reports r ON r.id = t.report_id
     JOIN users iu ON iu.id = t.investigator_id JOIN users ru ON ru.id = t.reporter_id
     WHERE t.investigator_id = ? OR t.reporter_id = ? ORDER BY t.id`,
    [u.id, u.id]
  );
  const chats = [];
  for (const t of threads) {
    const msgs = await db.all("SELECT id, sender_id, body_enc, created_at FROM chat_messages WHERE thread_id = ? ORDER BY id", [t.id]);
    const ids = msgs.map((m) => m.id);
    const files = {};
    if (ids.length) {
      const rows = await db.all(`SELECT id, message_id, name_enc, mime, size FROM chat_files WHERE message_id IN (${ids.map(() => "?").join(",")})`, ids);
      for (const f of rows) files[f.message_id] = { name: decrypt(f.name_enc), mime: f.mime, size: f.size };
    }
    chats.push({
      id: t.id, reportId: t.report_id, reportType: t.type, startedAt: t.created_at,
      investigator: t.investigator_username, reporter: t.reporter_username,
      messages: msgs.map((m) => ({ id: m.id, mine: m.sender_id === u.id, text: decrypt(m.body_enc), file: files[m.id] || null, createdAt: m.created_at })),
    });
  }

  const notifications = await db.all("SELECT id, report_id, distance_km, created_at, read_at FROM notifications WHERE user_id = ? ORDER BY id", [u.id]);
  const loc = await db.get("SELECT lat, lng, accuracy, updated_at FROM user_locations WHERE user_id = ?", [u.id]);

  res.json({
    exportedAt: new Date().toISOString(),
    note: "This export does not include your encrypted NID, ID-card image, or file contents. Contact an administrator if you need those.",
    account,
    investigator,
    reports: reports.map((r) => ({ ...r, is_public: !!r.is_public, files: reportFiles[r.id] || [] })),
    chats,
    notifications,
    lastLocation: loc || null,
  });
});

// ---------- who am I ----------
router.get("/me", async (req, res) => {
  res.json({ user: req.user ? await publicUser(req.user) : null });
});

module.exports = router;
