const express = require('express');
const db = require('../db');
const { authRequired } = require('../middleware/auth');

const router = express.Router();

// GET /api/notifications — the signed-in user's own, newest first
router.get('/', authRequired, async (req, res) => {
  const items = await db.query(
    `SELECT id, type, message, link, read_at, created_at
       FROM notifications WHERE user_id = $1 ORDER BY id DESC LIMIT 50`,
    [req.user.id],
  );
  const count = await db.get(
    `SELECT COUNT(*) AS n FROM notifications WHERE user_id = $1 AND read_at IS NULL`,
    [req.user.id],
  );
  res.json({ unread: Number(count.n), items });
});

// PATCH /api/notifications/read-all
router.patch('/read-all', authRequired, async (req, res) => {
  await db.run(
    `UPDATE notifications SET read_at = CURRENT_TIMESTAMP WHERE user_id = $1 AND read_at IS NULL`,
    [req.user.id],
  );
  res.json({ ok: true });
});

// PATCH /api/notifications/:id/read
router.patch('/:id/read', authRequired, async (req, res) => {
  await db.run(
    `UPDATE notifications SET read_at = CURRENT_TIMESTAMP WHERE id = $1 AND user_id = $2 AND read_at IS NULL`,
    [req.params.id, req.user.id],
  );
  res.json({ ok: true });
});

module.exports = router;
