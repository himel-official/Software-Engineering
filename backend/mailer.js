const nodemailer = require("nodemailer");

const HOST = (process.env.SMTP_HOST || "").trim();
const PORT = Number(process.env.SMTP_PORT || 587);
const USER = (process.env.SMTP_USER || "").trim();
const PASS = process.env.SMTP_PASS || "";
const FROM = (process.env.SMTP_FROM || "SafeVoice <no-reply@safevoice.local>").trim();
const APP_URL = (process.env.APP_URL || "http://localhost:5173").replace(/\/+$/, "");

let transporter = null;
function configured() {
  return !!(HOST && USER && PASS);
}

function getTransporter() {
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: HOST,
      port: PORT,
      secure: PORT === 465,
      auth: { user: USER, pass: PASS },
    });
  }
  return transporter;
}

async function sendMail({ to, subject, text }) {
  if (!configured()) {
    console.log(`\n[mail:development] To: ${to}\nSubject: ${subject}\n${text}\n`);
    return { sent: false };
  }
  try {
    await getTransporter().sendMail({ from: FROM, to, subject, text });
    return { sent: true };
  } catch (e) {
    console.error(`Mail could not be sent to ${to}:`, e.message);
    return { sent: false };
  }
}

module.exports = { sendMail, configured, APP_URL };
