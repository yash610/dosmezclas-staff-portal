const crypto = require('crypto');
const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../db');
const { isConfigured, sendMail } = require('../lib/mailer');

const router = express.Router();

const HOUR_MS = 60 * 60 * 1000;
const MAX_PER_HOUR = 3; // reset emails per account
const MIN_PASSWORD = 8;

// Only a hash is stored, so a leaked database can't be used to reset accounts.
const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex');
const isoFromNow = (ms) => new Date(Date.now() + ms).toISOString();

// Where the link points. Taken from settings, never from the request, so
// nobody can make us email a link to another site.
function appUrl() {
  const candidates = [process.env.APP_URL, ...(process.env.CORS_ORIGIN || '').split(',')];
  const url = candidates.map((s) => (s || '').trim()).find((s) => /^https?:\/\/[^*]+$/.test(s));
  return url ? url.replace(/\/+$/, '') : null;
}

// POST /api/auth/forgot-password   Body: { email }
// Gives the same answer whether or not the account exists.
router.post('/forgot-password', async (req, res) => {
  const email = String((req.body || {}).email || '').trim();
  if (!email) return res.status(400).json({ error: 'Email is required' });
  const base = appUrl();
  if (!isConfigured() || !base) {
    console.error('[password reset] SMTP_USER, SMTP_PASS and APP_URL must be set');
    return res.status(503).json({ error: 'Password reset emails are not set up yet. Please ask your manager.' });
  }

  try {
    const users = await db.query(
      `SELECT id, email FROM users WHERE LOWER(email) = LOWER($1) AND is_active`,
      [email],
    );
    for (const user of users) {
      const recent = await db.get(
        `SELECT COUNT(*) AS n FROM password_resets WHERE user_id = $1 AND created_at > $2`,
        [user.id, isoFromNow(-HOUR_MS)],
      );
      if (Number(recent.n) >= MAX_PER_HOUR) continue;

      const token = crypto.randomBytes(32).toString('hex');
      await db.run(
        `INSERT INTO password_resets (user_id, token_hash, expires_at, created_at) VALUES ($1, $2, $3, $4)`,
        [user.id, hashToken(token), isoFromNow(HOUR_MS), isoFromNow(0)],
      );
      // The token sits after # so it is never sent to a server or logged.
      await sendMail({
        to: user.email,
        subject: 'Reset your Dos Mezclas staff portal password',
        text: `Someone asked to reset the password for ${user.email} on the Dos Mezclas staff portal.\n\n`
          + `To choose a new password, open this link within 1 hour:\n${base}/reset-password#token=${token}\n\n`
          + `The link works once. If this wasn't you, ignore this email and your password will stay the same.\n`,
      });
    }
    res.json({ ok: true });
  } catch (err) {
    console.error('[password reset] could not send', err);
    res.status(502).json({ error: 'We could not send the email right now. Please try again in a few minutes.' });
  }
});

// POST /api/auth/reset-password   Body: { token, password }
router.post('/reset-password', async (req, res) => {
  const { token, password } = req.body || {};
  if (typeof token !== 'string' || !token) return res.status(400).json({ error: 'This reset link is not valid.' });
  if (typeof password !== 'string' || password.length < MIN_PASSWORD) {
    return res.status(400).json({ error: `Password must be at least ${MIN_PASSWORD} characters.` });
  }

  try {
    const row = await db.get(
      `SELECT r.id, r.user_id, u.email FROM password_resets r JOIN users u ON u.id = r.user_id
        WHERE r.token_hash = $1 AND r.used_at IS NULL AND r.expires_at > $2 AND u.is_active`,
      [hashToken(token), isoFromNow(0)],
    );
    const invalid = () => res.status(400).json({ error: 'This reset link has expired or was already used. Please request a new one.' });
    if (!row) return invalid();

    // Claim the link first: if two requests race, only one gets through.
    const claimed = await db.run(
      `UPDATE password_resets SET used_at = $1 WHERE id = $2 AND used_at IS NULL`,
      [isoFromNow(0), row.id],
    );
    if (!(claimed.rowCount ?? claimed.changes)) return invalid();

    await db.run(`UPDATE users SET password_hash = $1 WHERE id = $2`, [await bcrypt.hash(password, 10), row.user_id]);
    // Any other links still in the inbox stop working too.
    await db.run(`UPDATE password_resets SET used_at = $1 WHERE user_id = $2 AND used_at IS NULL`, [isoFromNow(0), row.user_id]);

    try {
      await sendMail({
        to: row.email,
        subject: 'Your Dos Mezclas staff portal password was changed',
        text: `The password for ${row.email} was just changed.\n\nIf this wasn't you, tell your manager right away.\n`,
      });
    } catch (err) {
      console.error('[password reset] confirmation email failed', err);
    }
    res.json({ ok: true, email: row.email });
  } catch (err) {
    console.error('[password reset]', err);
    res.status(500).json({ error: 'Something went wrong. Please try again.' });
  }
});

module.exports = router;
