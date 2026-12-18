require('dotenv').config();
const express = require('express');
const path = require('path');
const crypto = require('crypto');
const nodemailer = require('nodemailer');
const rateLimit = require('express-rate-limit');

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);S
app.use(express.json({ limit: '10kb' }));
app.use(express.static(path.join(__dirname, 'public')));

const otpStore = new Map();
const OTP_TTL_MS = 5 * 60 * 1000;
const RESEND_COOLDOWN_MS = 30 * 1000;
const MAX_VERIFY_ATTEMPTS = 5;

const sendLimiter = rateLimit({
  windowMs: 60 * 1000, limit: 2,
  standardHeaders: 'draft-7', legacyHeaders: false,
  message: { success: false, message: 'Please wait before requesting another OTP.' }
});
const verifyLimiter = rateLimit({
  windowMs: 10 * 60 * 1000, limit: 10,
  standardHeaders: 'draft-7', legacyHeaders: false,
  message: { success: false, message: 'Too many verification attempts. Please wait and try again.' }
});

function normalizeEmail(value) {
  return String(value || '').trim().toLowerCase();
}
function validEmail(value) {
  return value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value);
}
function mailerConfigured() {
  return Boolean(process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD);
}
function createMailer() {
  return nodemailer.createTransport({
    service: 'gmail',
    auth: {
      user: process.env.GMAIL_USER,
      pass: String(process.env.GMAIL_APP_PASSWORD || '').replace(/\s/g, '')
    }
  });
}

app.post('/api/otp/send', sendLimiter, async (req, res) => {
  const email = normalizeEmail(req.body?.email);
  if (!validEmail(email)) {
    return res.status(400).json({ success: false, message: 'Enter a valid email address.' });
  }
  if (!mailerConfigured()) {
    return res.status(503).json({ success: false, message: 'Email service is not configured yet. Please contact the project administrator.' });
  }

  const previous = otpStore.get(email);
  if (previous && Date.now() - previous.createdAt < RESEND_COOLDOWN_MS) {
    return res.status(429).json({ success: false, message: 'Please wait 30 seconds before requesting another OTP.' });
  }

  const otp = String(crypto.randomInt(100000, 1000000));
  const now = Date.now();
  const record = { otp, createdAt: now, expiresAt: now + OTP_TTL_MS, attempts: 0 };
  otpStore.set(email, record);

  try {
    const transporter = createMailer();
    await transporter.sendMail({
      from: `ULPIN 3D Property Mapping <${process.env.GMAIL_USER}>`,
      to: email,
      subject: 'Your ULPIN verification code',
      text: `Your ULPIN verification code is ${otp}. It expires in 5 minutes. Do not share this code with anyone.`,
      html: `<!doctype html><html><body style="font-family:Arial,sans-serif;color:#20243a"><div style="max-width:480px;margin:24px auto;padding:24px;border:1px solid #e5e7eb;border-radius:12px"><h2 style="margin-top:0">ULPIN Email Verification</h2><p>Use this one-time password to continue signing in to the ULPIN 3D Property Mapping System.</p><div style="font-size:32px;font-weight:700;letter-spacing:8px;padding:18px;background:#f4f5fb;text-align:center;border-radius:8px">${otp}</div><p>This code expires in <b>5 minutes</b>. Do not share it with anyone.</p><p style="font-size:12px;color:#6b7280">If you did not request this code, you can ignore this email.</p></div></body></html>`
    });
    return res.json({ success: true, message: 'OTP sent successfully. Check your inbox and spam folder.' });
  } catch (error) {
    otpStore.delete(email);
    console.error('Email OTP delivery failed:', error.message);
    return res.status(502).json({ success: false, message: 'Could not send the email. Check the Gmail app-password configuration and try again.' });
  }
});

app.post('/api/otp/verify', verifyLimiter, (req, res) => {
  const email = normalizeEmail(req.body?.email);
  const otp = String(req.body?.otp || '');
  if (!validEmail(email) || !/^\d{6}$/.test(otp)) {
    return res.status(400).json({ success: false, message: 'Enter a valid email address and six-digit OTP.' });
  }

  const record = otpStore.get(email);
  if (!record) {
    return res.status(400).json({ success: false, message: 'No active OTP found. Please request a new code.' });
  }
  if (Date.now() > record.expiresAt) {
    otpStore.delete(email);
    return res.status(400).json({ success: false, message: 'OTP expired. Please request a new code.' });
  }
  record.attempts += 1;
  if (record.attempts > MAX_VERIFY_ATTEMPTS) {
    otpStore.delete(email);
    return res.status(429).json({ success: false, message: 'Too many incorrect attempts. Please request a new OTP.' });
  }
  const supplied = Buffer.from(otp);
  const expected = Buffer.from(record.otp);
  const matches = supplied.length === expected.length && crypto.timingSafeEqual(supplied, expected);
  if (!matches) {
    return res.status(400).json({ success: false, message: 'Incorrect OTP. Please check the code and try again.' });
  }

  otpStore.delete(email);
  return res.json({ success: true, message: 'Email verified successfully.' });
});

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', emailConfigured: mailerConfigured() });
});

const port = Number(process.env.PORT || 3000);
app.listen(port, '0.0.0.0', () => {
  console.log(`ULPIN SIH email OTP server listening on port ${port}`);
});
