// In-app notifications. Every helper here is safe to await from a route:
// a notification problem is logged but never fails the action that caused it.

const db = require('../db');

const SHIFT_LABEL = { lunch: 'Lunch', dinner: 'Dinner', both: 'Lunch and Dinner' };

function shiftLabel(shiftType) {
  return SHIFT_LABEL[shiftType] || 'Off';
}

// '2026-12-24' -> 'Thu, Dec 24'
function dateLabel(iso) {
  return new Date(iso + 'T00:00:00Z').toLocaleDateString('en-US', {
    weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC',
  });
}

async function insert(userId, { type, message, link, ref }) {
  await db.run(
    `INSERT INTO notifications (user_id, type, message, link, ref) VALUES ($1, $2, $3, $4, $5)`,
    [userId, type, message, link || null, ref || null],
  );
}

async function notifyEmployee(employeeId, notification) {
  try {
    const row = await db.get(`SELECT user_id FROM employees WHERE id = $1`, [employeeId]);
    if (row && row.user_id) await insert(row.user_id, notification);
  } catch (err) {
    console.error('[notify] employee', err);
  }
}

// Tells every active manager. `message` may be a function of the employee's name.
async function notifyAdmins(employeeId, notification) {
  try {
    const emp = await db.get(`SELECT full_name FROM employees WHERE id = $1`, [employeeId]);
    const name = (emp && emp.full_name) || 'An employee';
    const admins = await db.query(`SELECT id FROM users WHERE role = 'admin' AND is_active`);
    const message = notification.message(name);
    for (const a of admins) await insert(a.id, { ...notification, message });
  } catch (err) {
    console.error('[notify] admins', err);
  }
}

// Drops approval alerts for a shift once they no longer apply (answered,
// reassigned or deleted) so nobody taps through to something that is gone.
async function clearShiftAlerts(scheduleId) {
  try {
    await db.run(`DELETE FROM notifications WHERE ref = $1`, [`shift-approval:${scheduleId}`]);
  } catch (err) {
    console.error('[notify] clear', err);
  }
}

module.exports = { notifyEmployee, notifyAdmins, clearShiftAlerts, shiftLabel, dateLabel };
