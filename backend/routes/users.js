const express = require("express");
const crypto = require("crypto");
const path = require("path");
const multer = require("multer");
const db = require("../db");
const { AVATAR_DIR, MAX_AVATAR_MB } = require("../config");
const storage = require("../storage");
const { encryptBuffer, decryptBuffer } = require("../crypto");
const { requireLogin } = require("../middleware/auth");
const { kindOfMime } = require("../files");
const { avatarUrl } = require("../avatar");

const router = express.Router();

const MIMES = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

function detectImage(buf) {
  if (buf.length > 4 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (buf.length > 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (buf.length > 12 && buf.subarray(0, 4).toString() === "RIFF" && buf.subarray(8, 12).toString() === "WEBP") return "image/webp";
  return null;
}

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_AVATAR_MB * 1024 * 1024, files: 1 } });
function uploadAvatar(req, res, next) {
  upload.single("avatar")(req, res, (err) => {
    if (err) {
      const msg = err.code === "LIMIT_FILE_SIZE" ? `Profile photo must be under ${MAX_AVATAR_MB} MB` : "Photo upload failed";
      return res.status(400).json({ error: msg });
    }
    next();
  });
}

// Public profile: basic public details and the posts this person chose to show publicly.
// The owner sees all of their own posts, including anonymous and withdrawn ones.
router.get("/:id/profile", async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0 || id >= 2147483647) return res.status(400).json({ error: "Invalid user" });
  const u = await db.get(
    `SELECT u.id, u.username, u.email, u.role, u.created_at, u.avatar_file, u.is_active,
            ip.job_type, ip.status AS inv_status, ip.verified_at, ip.bio
     FROM users u LEFT JOIN investigator_profiles ip ON ip.user_id = u.id
     WHERE u.id = ?`,
    [id]
  );
  if (!u || !u.is_active) return res.status(404).json({ error: "User not found" });

  const self = !!req.user && req.user.id === u.id;
  const where = self ? "user_id = ?" : "user_id = ? AND status = 'active' AND is_public = 1";
  const posts = await db.all(
    `SELECT id, type, description, occurred_at, created_at, status, is_public
     FROM reports WHERE ${where} ORDER BY created_at DESC LIMIT 100`,
    [u.id]
  );
  const ids = posts.map((p) => p.id);
  const files = {};
  if (ids.length) {
    const rows = await db.all(
      `SELECT id, report_id, mime, size FROM report_files WHERE report_id IN (${ids.map(() => "?").join(",")}) ORDER BY id`,
      ids
    );
    for (const f of rows) (files[f.report_id] ||= []).push({ id: f.id, mime: f.mime, kind: kindOfMime(f.mime), size: f.size });
  }
  const total = (await db.get(`SELECT COUNT(*) AS n FROM reports WHERE ${where}`, [u.id])).n;

  res.json({
    profile: {
      id: u.id,
      username: u.username,
      email: self ? u.email : null,
      role: u.role,
      createdAt: u.created_at,
      avatar: avatarUrl(u.id, u.avatar_file),
      isSelf: self,
      postCount: total,
      investigator: u.role === "investigator" ? {
        jobType: u.job_type,
        status: u.inv_status,
        verifiedAt: u.verified_at,
        bio: u.bio,
      } : null,
    },
    posts: posts.map((p) => ({ ...p, is_public: !!p.is_public, files: files[p.id] || [] })),
  });
});

// Profile photo. It is shown to the owner/admin, to logged-in users for investigator profiles,
// and publicly only when this user has at least one active public report.
router.get("/:id/avatar", async (req, res) => {
  const id = Number(req.params.id);
  const u = Number.isInteger(id) && id > 0 && id < 2147483647
    ? await db.get("SELECT id, role, avatar_file, avatar_mime FROM users WHERE id = ?", [id])
    : null;
  if (!u || !u.avatar_file) return res.status(404).json({ error: "No profile photo" });

  const self = !!req.user && req.user.id === u.id;
  const admin = req.user?.role === "admin";
  let allowed = self || admin;
  if (!allowed && u.role === "investigator" && req.user) allowed = true;
  if (!allowed) {
    const pub = await db.get("SELECT 1 AS ok FROM reports WHERE user_id = ? AND is_public = 1 AND status = 'active' LIMIT 1", [u.id]);
    allowed = !!pub;
  }
  if (!allowed) return res.status(404).json({ error: "No profile photo" });

  const stored = await storage.load(AVATAR_DIR, path.basename(u.avatar_file));
  if (!stored) return res.status(404).json({ error: "Profile photo is missing" });
  res.setHeader("Content-Type", u.avatar_mime || "image/jpeg");
  res.setHeader("Cache-Control", "private, max-age=86400");
  res.send(decryptBuffer(stored));
});

router.post("/me/avatar", requireLogin, uploadAvatar, async (req, res) => {
  if (!req.file) return res.status(400).json({ error: "Choose a profile photo" });
  const mime = detectImage(req.file.buffer);
  if (!mime || !MIMES[mime]) return res.status(400).json({ error: "Profile photo must be a JPG, PNG or WebP image" });

  const old = await db.get("SELECT avatar_file FROM users WHERE id = ?", [req.user.id]);
  const fileName = crypto.randomBytes(24).toString("hex") + ".enc";
  await storage.save(AVATAR_DIR, fileName, encryptBuffer(req.file.buffer), "application/octet-stream");
  await db.run("UPDATE users SET avatar_file = ?, avatar_mime = ? WHERE id = ?", [fileName, mime, req.user.id]);
  if (old?.avatar_file) await storage.remove(AVATAR_DIR, path.basename(old.avatar_file));
  res.json({ ok: true, avatar: avatarUrl(req.user.id, fileName) });
});

router.delete("/me/avatar", requireLogin, async (req, res) => {
  const old = await db.get("SELECT avatar_file FROM users WHERE id = ?", [req.user.id]);
  await db.run("UPDATE users SET avatar_file = NULL, avatar_mime = NULL WHERE id = ?", [req.user.id]);
  if (old?.avatar_file) await storage.remove(AVATAR_DIR, path.basename(old.avatar_file));
  res.json({ ok: true, avatar: null });
});

module.exports = router;
