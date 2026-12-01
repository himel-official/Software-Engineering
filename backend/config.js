// ---------- Crime types ----------
// permanent: true  => the dot never fades (serious crimes)
// Each crime type has its own colour on the map, matching the SafeVoice design.
const CRIME_TYPES = [
  { key: "theft",      label: "Theft",                  color: "#8B5CF6", permanent: false },
  { key: "mugging",    label: "Mugging / Snatching",    color: "#EC4899", permanent: false },
  { key: "burglary",   label: "Burglary",               color: "#F97316", permanent: false },
  { key: "assault",    label: "Assault",                color: "#EF4444", permanent: false },
  { key: "vandalism",  label: "Vandalism",              color: "#EAB308", permanent: false },
  { key: "drugs",      label: "Drug activity",          color: "#22C55E", permanent: false },
  { key: "harassment", label: "Harassment / Stalking",  color: "#14B8A6", permanent: false },
  { key: "fraud",      label: "Fraud / Scam",           color: "#3B82F6", permanent: false },
  { key: "arson",      label: "Arson",                  color: "#B45309", permanent: false },
  { key: "kidnapping", label: "Kidnapping",             color: "#1E3A8A", permanent: true  },
  { key: "murder",     label: "Murder",                 color: "#991B1B", permanent: true  },
  { key: "rape",       label: "Rape / Sexual assault",  color: "#111827", permanent: true  },
];

// Ordinary crime dots fade from fully visible to MIN_OPACITY over FADE_DAYS.
const FADE_DAYS = 90;
const MIN_OPACITY = 0.08;

// National ID number: digits only, 8-20 long. Change this if your country's format is stricter.
const NID_RE = /^\d{8,20}$/;

// ---------- file storage ----------
// Files live in a private Supabase Storage bucket (see storage.js). These are the folder names inside the bucket.
const ID_DIR = "id-cards";          // investigator ID cards (encrypted)
const CHAT_FILE_DIR = "chat-files"; // private chat attachments (encrypted)
const REPORT_FILE_DIR = "report-files"; // public crime-report attachments (plain: they are public anyway)
const AVATAR_DIR = "avatars";       // profile photos (encrypted)

// ---------- uploads ----------
const MAX_FILE_MB = 25;          // per file (chat attachment or report attachment)
const MAX_REPORT_FILES = 5;      // attachments per crime report
const MAX_AVATAR_MB = 5;         // profile photo

// ---------- nearby-crime notifications ----------
const NOTIFY_RADIUS_KM = 5;               // notify users whose last location is within this distance of a new crime
const NOTIFY_LOCATION_MAX_AGE_HOURS = 72; // ignore locations older than this when a report is posted
const NOTIFY_CATCHUP_HOURS = 24;          // when a user's location updates, also alert them about crimes posted in the last X hours nearby

module.exports = {
  CRIME_TYPES, FADE_DAYS, MIN_OPACITY, NID_RE,
  ID_DIR, CHAT_FILE_DIR, REPORT_FILE_DIR, AVATAR_DIR,
  MAX_FILE_MB, MAX_REPORT_FILES, MAX_AVATAR_MB,
  NOTIFY_RADIUS_KM, NOTIFY_LOCATION_MAX_AGE_HOURS, NOTIFY_CATCHUP_HOURS,
};
