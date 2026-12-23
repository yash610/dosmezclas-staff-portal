// Single source of truth for shift start/end times. Employees and admins only
// ever pick a shift TYPE (lunch / dinner / both) — the actual clock times are
// derived here so they can never drift out of sync between availability and
// the schedule.

// Restaurant hours by weekday (0=Sun..6=Sat): [lunch start, lunch end = dinner
// start, dinner end]. Each period applies from its date onward, so shifts that
// were already worked keep the hours in force at the time.
// To change hours, add a new period at the top. Keep client/src/lib/dates.js in sync.
const NEW_HOURS_FROM = '2026-12-24';
const PERIODS = [
  {
    from: NEW_HOURS_FROM,
    days: {
      0: ['11:30', '16:00', '20:00'], // Sun
      1: ['10:30', '16:00', '21:00'], // Mon (closed; kept so old records still resolve)
      2: ['10:30', '16:00', '21:00'], // Tue
      3: ['10:30', '16:00', '21:00'], // Wed
      4: ['10:30', '16:00', '21:00'], // Thu
      5: ['10:30', '16:00', '22:00'], // Fri
      6: ['11:30', '16:00', '22:00'], // Sat
    },
  },
  {
    from: '0000-00-00',
    days: {
      0: ['10:00', '15:00', '20:00'],
      1: ['10:00', '15:00', '21:00'],
      2: ['10:00', '15:00', '21:00'],
      3: ['10:00', '15:00', '21:00'],
      4: ['10:00', '15:00', '21:00'],
      5: ['10:00', '15:00', '22:00'],
      6: ['10:00', '15:00', '22:00'],
    },
  },
];

function hoursFor(iso) {
  return PERIODS.find((p) => iso >= p.from).days[new Date(iso + 'T00:00:00Z').getUTCDay()];
}

const SHIFT_TYPES = ['lunch', 'dinner', 'both'];

// Returns { start_time, end_time } for a date + shift type, or nulls if
// shiftType isn't valid (i.e. the employee marked themselves unavailable).
function computeShiftTimes(iso, shiftType) {
  const [lunchStart, change, dinnerEnd] = hoursFor(iso);
  if (shiftType === 'lunch') return { start_time: lunchStart, end_time: change };
  if (shiftType === 'dinner') return { start_time: change, end_time: dinnerEnd };
  if (shiftType === 'both') return { start_time: lunchStart, end_time: dinnerEnd };
  return { start_time: null, end_time: null };
}

// Maps a JS Date.getUTCDay() index (0=Sun..6=Sat) to our weekday label.
const JS_DOW_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function weekdayLabelFromIso(iso) {
  return JS_DOW_LABELS[new Date(iso + 'T00:00:00Z').getUTCDay()];
}

// Monday (ISO date) of the week containing the given ISO date.
function mondayOfIso(iso) {
  const d = new Date(iso + 'T00:00:00Z');
  const day = d.getUTCDay();
  const diff = (day === 0 ? -6 : 1 - day);
  d.setUTCDate(d.getUTCDate() + diff);
  return d.toISOString().slice(0, 10);
}

// Converts an ISO date to the availability table's day_of_week index
// (0=Mon..6=Sun).
function availabilityDowFromIso(iso) {
  const jsDow = new Date(iso + 'T00:00:00Z').getUTCDay(); // 0=Sun..6=Sat
  return jsDow === 0 ? 6 : jsDow - 1;
}

module.exports = {
  NEW_HOURS_FROM,
  SHIFT_TYPES,
  computeShiftTimes,
  weekdayLabelFromIso,
  mondayOfIso,
  availabilityDowFromIso,
};
