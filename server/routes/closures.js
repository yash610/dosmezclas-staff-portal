const express = require('express');
const db = require('../db');
const { authRequired, adminOnly } = require('../middleware/auth');
const { mondayOfIso } = require('../lib/shiftTimes');
const { closuresForWeek, isPermanentlyClosed, isValidDate } = require('../lib/closures');
const { notifyEmployee, clearShiftAlerts, shiftLabel, dateLabel } = require('../lib/notify');

const router = express.Router();

// Today's date at the restaurant (Aubrey, TX), not on the server's UTC clock.
function restaurantToday() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago' }).format(new Date());
}

// GET /api/closures?week=YYYY-MM-DD — closed days that week (everyone)
router.get('/', authRequired, async (req, res) => {
  const week = isValidDate(req.query.week) ? req.query.week : restaurantToday();
  const weekStart = mondayOfIso(week);
  res.json({ week_start: weekStart, days: await closuresForWeek(weekStart) });
});

// POST /api/closures — admin marks a day closed.
// Body: { date, label, remove_shifts }
// If people are already scheduled, nothing changes unless remove_shifts is
// true; then their shifts are removed and each of them is notified.
router.post('/', authRequired, adminOnly, async (req, res) => {
  const { date, remove_shifts } = req.body || {};
  const label = String((req.body || {}).label || '').trim().slice(0, 60) || null;
  if (!isValidDate(date)) return res.status(400).json({ error: 'A valid date is required' });
  if (isPermanentlyClosed(date)) return res.status(400).json({ error: 'Mondays are already closed.' });

  const shifts = await db.query(`SELECT * FROM schedules WHERE shift_date = $1`, [date]);
  if (shifts.length && date < restaurantToday()) {
    return res.status(400).json({ error: 'That day has passed and has recorded shifts, so it cannot be closed.' });
  }
  if (shifts.length && remove_shifts !== true) {
    return res.status(409).json({
      error: `${shifts.length} shift${shifts.length > 1 ? 's are' : ' is'} scheduled that day. Confirm to remove them.`,
      shifts: shifts.length,
    });
  }

  // Close the day first so nothing new can be booked while shifts are removed.
  await db.run(
    `INSERT INTO closed_days (closed_date, label) VALUES ($1, $2)
     ON CONFLICT (closed_date) DO UPDATE SET label = excluded.label`,
    [date, label],
  );

  for (const s of shifts) {
    await db.run(`UPDATE shift_requests SET status = 'rejected' WHERE schedule_id = $1 AND status = 'approved'`, [s.id]);
    // Back to pending, so it can be approved again if the day is reopened.
    await db.run(`UPDATE availability SET status = 'pending', schedule_id = NULL WHERE schedule_id = $1`, [s.id]);
    await db.run(`DELETE FROM schedules WHERE id = $1`, [s.id]);
    await clearShiftAlerts(s.id);
    await notifyEmployee(s.employee_id, {
      type: 'day_closed',
      message: `The restaurant will be closed on ${dateLabel(date)}${label ? ` (${label})` : ''}. Your ${s.shift_type ? `${shiftLabel(s.shift_type)} ` : ''}shift was removed.`,
      link: `/schedule?week=${mondayOfIso(date)}`,
    });
  }
  res.status(201).json({ date, label, removed: shifts.length });
});

// DELETE /api/closures/:date — admin reopens a day
router.delete('/:date', authRequired, adminOnly, async (req, res) => {
  if (!isValidDate(req.params.date)) return res.status(400).json({ error: 'A valid date is required' });
  if (isPermanentlyClosed(req.params.date)) return res.status(400).json({ error: 'Mondays are always closed.' });
  await db.run(`DELETE FROM closed_days WHERE closed_date = $1`, [req.params.date]);
  res.json({ ok: true });
});

module.exports = router;
