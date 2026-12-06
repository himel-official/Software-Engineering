const express = require("express");
const rateLimit = require("express-rate-limit");

const router = express.Router();

const SYSTEM_PROMPT = `You are the SafeVoice Help Desk, a friendly in-app assistant for a community crime-reporting website used in Bangladesh.

What SafeVoice offers:
- Report a crime with type, time, description, a map location and optional attachments.
- Users can report anonymously or show their profile.
- The Home page shows crime statistics, filters and community reports.
- The Full map has place search, a drop-pin tool, map layers and a crime-type legend.
- Nearby crime alerts (about 5 km) appear under Notifications (bell icon).
- Messages let users chat with investigators/admins about their reports.
- My reports shows submitted reports and their status.
- Investigator registration requires an ID card and admin verification. Verified investigators can see exact locations.
- Profile settings control map style, distance units, time format, default identity, reduce motion, security sessions and data export.

Rules:
- Only help with SafeVoice features, account safety and how to use the app.
- Never ask for or repeat NID numbers, passwords, exact home addresses or other sensitive personal data.
- Never claim that you submitted, edited or deleted a report. Explain where the user can do it themselves.
- For emergencies or immediate danger, tell the user to call 999 (Bangladesh emergency services) or local police now. SafeVoice is not an emergency service.
- Do not give legal or medical advice.
- Never invent features or promise outcomes. If you are unsure, say so and suggest Profile settings or contacting an admin through Messages.
- Keep answers short and practical (under 120 words). Use simple "•" bullet lines when helpful, not tables or markdown headings.
- Reply in the same language the user used (English, Bengali or Banglish). If they write Banglish, answer in Banglish.`;

const GUIDE = [
  {
    match: /emergency|danger|unsafe|urgent|999|help me now|attack|threat|hurt|violence/i,
    answer: "If you or someone else is in immediate danger, call 999 (Bangladesh emergency services) or the local police right now. SafeVoice is not an emergency service, so a report here may not be seen immediately. After you are safe, you can report the incident from the Report a crime page.",
  },
  {
    match: /anonym|identity|hide my name|hide.*(name|profile)/i,
    answer: "Yes — on the report form, set Identity to Anonymous. Your username is not shown on the report. If you pick Show my profile, your username is visible with the report. You can set a default identity in Profile settings.",
  },
  {
    match: /how.*report|report.*crime|submit.*report|file.*report|create.*report/i,
    answer: "Open Report a crime from the top navigation (you need to be logged in). Choose the crime type, when it happened, write a short description, pick the location on the map and attach evidence if you have it. Choose Anonymous or Show my profile, then submit. You can follow the status in My reports.",
  },
  {
    match: /alert|notification|notify|nearby|near me|5 ?km/i,
    answer: "Nearby alerts appear under Notifications (the bell icon). They cover crimes within about 5 km of you. Allow location permission so SafeVoice can send relevant alerts. You can also open the Full map and filter the crime list to see what is around you.",
  },
  {
    match: /message|chat|contact.*(investigator|police|admin)|talk.*(investigator|police|admin)/i,
    answer: "Open Messages in the top navigation to chat with investigators or admins about your reports. Unread messages show a badge on the Messages link. Never share your password, NID number or other sensitive details in a chat.",
  },
  {
    match: /full map|search|drop.*pin|pin|map layer|location on map|filter.*map/i,
    answer: "On Full map: type a place in the search box at the top-left to jump there, or press Pin and tap the map to drop a pin. The ⋮ menu on a pin shows coordinates and actions. The layers button changes the map style, and the right-hand crime list explains the dot colours. Locations on the public map are rounded to about 110 m.",
  },
  {
    match: /my report|report status|status.*report|update.*report|see.*my report/i,
    answer: "Open My reports in the top navigation to see your submitted reports and their status. Open a report to review its details and updates. If you need to discuss it, use Messages to contact the investigator or admin handling it.",
  },
  {
    match: /investigator|verify|verification|journalist|police.*register|id card|exact location/i,
    answer: "To register as an investigator (police/journalist), create an account, choose the investigator option and upload your ID card. An admin reviews it. Verified investigators can see exact report locations. If your verification is pending, check My reports or contact an admin through Messages.",
  },
  {
    match: /password|login|log in|sign in|sign up|register|email|account|forgot/i,
    answer: "Use Login or Register in the top navigation. Registration needs a username, email, password and NID; verify your email from the link we send. If you forgot your password, use “Forgot password” on the login page. Never share your password or NID with anyone, including someone claiming to be an admin.",
  },
  {
    match: /privacy|private|data|exact location|rounded|share.*location|track/i,
    answer: "Public map locations are rounded to about 110 m; exact coordinates are visible only to verified investigators. Your live location is used for nearby alerts and is shared only while SafeVoice is open. You can review security sessions and export your data in Profile settings. Never post your home address or NID in a report or chat.",
  },
  {
    match: /setting|dark|theme|unit|kilomet|mile|time format|motion|export|download.*data/i,
    answer: "Open Profile settings (gear icon). There you can change the map style, distance units, time format, default identity and reduce motion, and manage security sessions or export your data. The moon/sun button in the header switches between dark and light theme.",
  },
];

function guideReply(text) {
  const hit = GUIDE.find((item) => item.match.test(text));
  if (hit) return hit.answer;
  return "I can help you report a crime, use anonymous mode, search or pin places on the Full map, find nearby alerts, use Messages, check My reports, understand privacy, or set up investigator verification. What would you like to do?";
}

function getProvider() {
  const geminiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  if (geminiKey) {
    return {
      id: "gemini",
      key: geminiKey,
      model: process.env.GEMINI_MODEL || "gemini-2.0-flash",
    };
  }
  if (process.env.OPENAI_API_KEY) {
    return {
      id: "openai",
      key: process.env.OPENAI_API_KEY,
      model: process.env.OPENAI_MODEL || "gpt-4o-mini",
      url: process.env.OPENAI_BASE_URL || "https://api.openai.com/v1/chat/completions",
    };
  }
  if (process.env.OPENROUTER_API_KEY) {
    return {
      id: "openrouter",
      key: process.env.OPENROUTER_API_KEY,
      model: process.env.OPENROUTER_MODEL || "openai/gpt-4o-mini",
      url: "https://openrouter.ai/api/v1/chat/completions",
    };
  }
  // Keyless demo AI so the help desk still works without a paid key.
  // Set HELP_DESK_KEYLESS_AI=false to use only the built-in guide.
  if (process.env.HELP_DESK_KEYLESS_AI !== "false") {
    return {
      id: "pollinations",
      model: process.env.POLLINATIONS_MODEL || "openai-fast",
      url: "https://text.pollinations.ai/",
    };
  }
  return null;
}

async function askGemini(provider, messages) {
  const contents = messages.map((m) => ({
    role: m.role === "assistant" ? "model" : "user",
    parts: [{ text: m.content }],
  }));
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(provider.model)}:generateContent?key=${encodeURIComponent(provider.key)}`;
  const r = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
      contents,
      generationConfig: { temperature: 0.4, maxOutputTokens: 500 },
    }),
    signal: AbortSignal.timeout(20000),
  });
  if (!r.ok) throw new Error(`Gemini ${r.status}`);
  const data = await r.json();
  return (data.candidates?.[0]?.content?.parts || []).map((p) => p.text || "").join("").trim();
}

async function askOpenAI(provider, messages) {
  const headers = { "Content-Type": "application/json" };
  if (provider.key) headers.Authorization = `Bearer ${provider.key}`;
  if (provider.id === "openrouter") {
    headers["HTTP-Referer"] = process.env.APP_URL || "http://localhost:5173";
    headers["X-Title"] = "SafeVoice Help Desk";
  }
  const r = await fetch(provider.url, {
    method: "POST",
    headers,
    body: JSON.stringify({
      model: provider.model,
      messages: [{ role: "system", content: SYSTEM_PROMPT }, ...messages],
      temperature: 0.4,
      max_tokens: 500,
    }),
    signal: AbortSignal.timeout(25000),
  });
  if (!r.ok) throw new Error(`${provider.id} ${r.status}`);
  const data = await r.json();
  return (data.choices?.[0]?.message?.content || "").trim();
}

// Keyless demo provider: plain-text reply, no API key needed.
async function askPollinations(provider, messages) {
  const r = await fetch(provider.url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: provider.model,
      messages: [{ role: "system", content: SYSTEM_PROMPT }, ...messages],
    }),
    signal: AbortSignal.timeout(25000),
  });
  if (!r.ok) {
    const detail = (await r.text()).slice(0, 200);
    throw new Error(`pollinations ${r.status} ${detail}`);
  }
  const text = (await r.text()).trim();
  if (!text) return "";
  try {
    const data = JSON.parse(text);
    return (data.choices?.[0]?.message?.content || data.reply || "").trim() || text;
  } catch {
    return text;
  }
}

const chatLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  limit: 40,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many help desk messages. Please wait a few minutes." },
});

// POST /api/help/chat { messages: [{ role: "user"|"assistant", content }] }
// Uses a configured AI provider when available, otherwise a built-in app guide.
router.post("/chat", chatLimiter, async (req, res) => {
  const raw = Array.isArray(req.body?.messages) ? req.body.messages : [];
  const messages = raw
    .filter((m) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
    .slice(-12)
    .map((m) => ({ role: m.role, content: m.content.trim().slice(0, 1200) }))
    .filter((m) => m.content);

  if (!messages.length || messages[messages.length - 1].role !== "user") {
    return res.status(400).json({ error: "Ask a question first" });
  }

  const last = messages[messages.length - 1].content;
  const provider = getProvider();
  if (!provider) return res.json({ reply: guideReply(last), mode: "guide" });

  try {
    const raw = provider.id === "gemini"
      ? await askGemini(provider, messages)
      : provider.id === "pollinations"
        ? await askPollinations(provider, messages)
        : await askOpenAI(provider, messages);
    const reply = String(raw || "")
      .replace(/[\p{Cc}\p{Cf}]/gu, "")
      .replace(/[ \t]+\n/g, "\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
    if (!reply) throw new Error("Empty AI reply");
    res.json({ reply, mode: "ai" });
  } catch (e) {
    console.error("Help desk AI error:", e.message);
    res.json({ reply: guideReply(last), mode: "guide" });
  }
});

module.exports = router;
