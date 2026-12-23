// Which days the restaurant is closed. Mondays are always closed; any other
// day can be closed by a manager (holidays) and lives in the closed_days table.

const db = require('../db');
const { weekdayLabelFromIso } = require('./shiftTimes');
const { dateLabel } = require('./notify');

const PERMANENT_WEEKDAY = 'Mon';

function addDaysIso(iso, n) {
  const d = new Date(iso + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

function isValidDate(iso) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso || '')) return false;
  const d = new Date(iso + 'T00:00:00Z');
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === iso;
}

function isPermanentlyClosed(iso) {
  return weekdayLabelFromIso(iso) === PERMANENT_WEEKDAY;
}

// Closed days in the week starting at weekStart (a Monday), keyed by position:
// day_of_week is 0=Mon..6=Sun, matching the availability table.
async function closuresForWeek(weekStart) {
  const rows = await db.query(
    `SELECT closed_date, label FROM closed_days WHERE closed_date BETWEEN $1 AND $2`,
    [weekStart, addDaysIso(weekStart, 6)],
  );
  const labels = new Map(rows.map((r) => [r.closed_date, r.label]));
  const out = [];
  for (let i = 0; i < 7; i += 1) {
    const date = addDaysIso(weekStart, i);
    const permanent = isPermanentlyClosed(date);
    if (permanent || labels.has(date)) {
      out.push({ date, day_of_week: i, label: labels.get(date) || null, permanent });
    }
  }
  return out;
}

// Message explaining why nothing can be booked on this date, or null if open.
async function closedMessage(iso) {
  if (!isValidDate(iso)) return null;
  if (isPermanentlyClosed(iso)) return 'The restaurant is closed on Mondays.';
  const row = await db.get(`SELECT label FROM closed_days WHERE closed_date = $1`, [iso]);
  if (!row) return null;
  return `The restaurant is closed on ${dateLabel(iso)}${row.label ? ` (${row.label})` : ''}.`;
}

module.exports = { closuresForWeek, closedMessage, isPermanentlyClosed, isValidDate };
