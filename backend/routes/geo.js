const express = require("express");
const router = express.Router();

const cache = new Map();
const searchCache = new Map();
let lastRequest = 0;

async function throttle() {
  const wait = 1100 - (Date.now() - lastRequest);
  if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
  lastRequest = Date.now();
}

// Search for a place/address through OpenStreetMap Nominatim.
// Results are cached, and requests are throttled to respect the public service.
router.get("/search", async (req, res) => {
  const q = String(req.query.q || "").trim();
  if (q.length < 3 || q.length > 120) {
    return res.status(400).json({ error: "Enter at least 3 characters" });
  }
  const key = q.toLowerCase();
  if (searchCache.has(key)) return res.json(searchCache.get(key));

  try {
    await throttle();
    const params = new URLSearchParams({
      format: "jsonv2",
      q,
      limit: "6",
      addressdetails: "1",
      "accept-language": "en",
    });
    const r = await fetch(`https://nominatim.openstreetmap.org/search?${params}`, {
      headers: {
        "User-Agent": "SafeVoice/1.0 (community crime reporting map)",
        "Accept-Language": "en",
      },
      signal: AbortSignal.timeout(8000),
    });
    if (!r.ok) throw new Error(`Nominatim ${r.status}`);
    const data = await r.json();
    const out = {
      results: (Array.isArray(data) ? data : [])
        .map((d) => ({
          lat: Number(d.lat),
          lng: Number(d.lon),
          label: d.display_name || "",
          type: d.type || "",
          details: d.address || {},
        }))
        .filter((d) => Number.isFinite(d.lat) && Number.isFinite(d.lng) && d.label),
    };
    if (searchCache.size > 500) searchCache.clear();
    searchCache.set(key, out);
    res.json(out);
  } catch (e) {
    res.status(502).json({ error: "Could not search right now" });
  }
});

// Reverse geocode a map point through OpenStreetMap Nominatim.
// Results are cached, and requests are throttled to respect the public service.
router.get("/reverse", async (req, res) => {
  const lat = Number(req.query.lat);
  const lon = Number(req.query.lng ?? req.query.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
    return res.status(400).json({ error: "Invalid location" });
  }
  const key = `${lat.toFixed(5)},${lon.toFixed(5)}`;
  if (cache.has(key)) return res.json(cache.get(key));

  try {
    await throttle();
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}&zoom=18&addressdetails=1`;
    const r = await fetch(url, {
      headers: {
        "User-Agent": "SafeVoice/1.0 (community crime reporting map)",
        "Accept-Language": "en",
      },
      signal: AbortSignal.timeout(8000),
    });
    if (!r.ok) throw new Error(`Nominatim ${r.status}`);
    const data = await r.json();
    const out = { address: data.display_name || "", details: data.address || {} };
    if (cache.size > 1000) cache.clear();
    cache.set(key, out);
    res.json(out);
  } catch (e) {
    res.status(502).json({ error: "Could not look up the address right now" });
  }
});

module.exports = router;
