const express = require("express");
const db = require("../db");
const { requireLogin, requireRole } = require("../middleware/auth");
const { avatarUrl } = require("../avatar");

const router = express.Router();
router.use(requireLogin); // profiles are visible to logged-in people only

// An investigator edits the public text on their own profile
router.put("/me", requireRole("investigator"), async (req, res) => {
  const bio = String((req.body && req.body.bio) || "").trim();
  if (bio.length > 500) return res.status(400).json({ error: "Bio can be at most 500 characters" });
  await db.run("UPDATE investigator_profiles SET bio = ? WHERE user_id = ?", [bio, req.user.id]);
  res.json({ ok: true });
});

// Public investigator profile. Private details (real name, organization, NID, ID card) are NEVER included.
// Looked up by account id, because usernames are not unique.
router.get("/:id", async (req, res) => {
  const row = await db.get(
      `SELECT u.id, u.username, u.created_at, u.avatar_file, ip.job_type, ip.status, ip.verified_at, ip.bio
       FROM users u JOIN investigator_profiles ip ON ip.user_id = u.id
       WHERE u.id = ? AND u.role = 'investigator'`,
    [Number(req.params.id) || 0]
  );
  if (!row) return res.status(404).json({ error: "Investigator not found" });

  const conversations = (await db.get("SELECT COUNT(*) AS n FROM chat_threads WHERE investigator_id = ?", [row.id])).n;
  res.json({
    profile: {
      id: row.id,
      username: row.username,
      jobType: row.job_type,
      status: row.status,
      verifiedAt: row.status === "verified" ? row.verified_at : null,
      memberSince: row.created_at,
      bio: row.bio,
      avatar: avatarUrl(row.id, row.avatar_file),
      conversations,
    },
  });
});

module.exports = router;
