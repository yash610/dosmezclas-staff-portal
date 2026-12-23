// Date helpers shared by pages.

export function isoDate(d = new Date()) {
  const x = new Date(d);
  x.setHours(0,0,0,0);
  return x.toISOString().slice(0, 10);
}

export function mondayOf(date = new Date()) {
  const d = new Date(date);
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  d.setHours(0,0,0,0);
  return d;
}

// Week to open first: ?week=YYYY-MM-DD from a notification link, else this week.
export function initialWeek(searchParams) {
  const w = searchParams.get('week');
  return weekOf(w);
}

// Monday of the week containing an ISO date (this week if it isn't a date).
export function weekOf(iso) {
  const valid = /^\d{4}-\d{2}-\d{2}$/.test(iso || '');
  return isoDate(mondayOf(valid ? new Date(iso + 'T00:00:00') : new Date()));
}

export function addDays(date, n) {
  const d = new Date(date);
  d.setDate(d.getDate() + n);
  return d;
}

export function weekDays(weekStartIso) {
  const start = new Date(weekStartIso + 'T00:00:00');
  return Array.from({ length: 7 }, (_, i) => {
    const d = addDays(start, i);
    return {
      iso: isoDate(d),
      label: d.toLocaleDateString(undefined, { weekday: 'short' }),
      day: d.getDate(),
      month: d.toLocaleDateString(undefined, { month: 'short' }),
    };
  });
}

export function fmtTime(t) {
  if (!t) return '';
  const [h, m] = t.split(':').map(Number);
  const ampm = h >= 12 ? 'p' : 'a';
  const hh = ((h + 11) % 12) + 1;
  return m ? `${hh}:${String(m).padStart(2,'0')}${ampm}` : `${hh}${ampm}`;
}

export function hoursBetween(start, end, breakMin = 0) {
  if (!start || !end) return 0;
  const [sh, sm] = start.split(':').map(Number);
  const [eh, em] = end.split(':').map(Number);
  let mins = (eh * 60 + em) - (sh * 60 + sm);
  if (mins <= 0) mins += 24 * 60;
  mins -= (breakMin || 0);
  return Math.max(0, mins) / 60;
}

export const DAY_NAMES = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];

// Restaurant hours by weekday (0=Sun..6=Sat): [lunch start, lunch end = dinner
// start, dinner end]. Each period applies from its date onward, so shifts that
// were already worked keep the hours in force at the time.
// To change hours, add a new period at the top. Keep server/lib/shiftTimes.js in sync.
// The server decides the stored times; this copy is for display.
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

// When lunch ends and dinner begins on a given date, as 'HH:MM'.
export function lunchEndFor(iso) {
  return hoursFor(iso)[1];
}

export function timeRange(start, end) {
  return `${fmtTime(start)} – ${fmtTime(end)}`;
}

export function shiftTimeLabel(shiftType, iso) {
  if (!iso) return '';
  const [lunchStart, change, dinnerEnd] = hoursFor(iso);
  if (shiftType === 'lunch') return timeRange(lunchStart, change);
  if (shiftType === 'dinner') return timeRange(change, dinnerEnd);
  if (shiftType === 'both') return timeRange(lunchStart, dinnerEnd);
  return '';
}

export const SHIFT_TYPE_LABEL = { lunch: 'Lunch', dinner: 'Dinner', both: 'Both' };
