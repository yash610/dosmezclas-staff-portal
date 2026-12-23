import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { addDays, initialWeek, weekOf, isoDate, mondayOf, DAY_NAMES, shiftTimeLabel, SHIFT_TYPE_LABEL } from '../lib/dates.js';
import Badge from '../components/Badge.jsx';
import Modal from '../components/Modal.jsx';

const SHIFT_LABELS = SHIFT_TYPE_LABEL;

// "Lunch only" when just part of a "both" offer was approved, else ''.
function partialLabel(row) {
  const partial = row.status === 'approved' && row.shift_type === 'both'
    && row.approved_type && row.approved_type !== 'both';
  return partial ? `${SHIFT_LABELS[row.approved_type]} only` : '';
}

// ISO date of day i (0=Mon..6=Sun) in the week.
function dateAt(weekStart, i) {
  return isoDate(addDays(new Date(weekStart + 'T00:00:00'), i));
}

// Closed days for the week, keyed by day index (0=Mon..6=Sun).
function useClosures(weekStart) {
  const [closed, setClosed] = useState({});
  useEffect(() => {
    let current = true;
    api.get(`/api/closures?week=${weekStart}`)
      .then((res) => { if (current) setClosed(Object.fromEntries((res.days || []).map((c) => [c.day_of_week, c]))); })
      .catch(() => {});
    return () => { current = false; };
  }, [weekStart]);
  return closed;
}

// ─── Admin view ───────────────────────────────────────────────────────────────
function AdminAvailability() {
  const [searchParams] = useSearchParams();
  const [weekStart, setWeekStart] = useState(() => initialWeek(searchParams));
  const [grid, setGrid] = useState({});
  const [employees, setEmployees] = useState([]);
  const [busyId, setBusyId] = useState(null);
  const [choosing, setChoosing] = useState(null); // 'both' submission being approved
  const [err, setErr] = useState('');
  const closed = useClosures(weekStart);

  function shiftWeek(delta) {
    const d = new Date(weekStart + 'T00:00:00');
    d.setDate(d.getDate() + delta * 7);
    setWeekStart(isoDate(d));
  }

  useEffect(() => {
    api.get('/api/employees').then(setEmployees);
  }, []);

  function load() {
    if (!employees.length) return;
    api.get(`/api/availability/all?week_start=${weekStart}`).then(({ rows }) => {
      const map = {};
      for (const emp of employees) {
        map[emp.id] = { full_name: emp.full_name, days: {} };
      }
      for (const r of rows || []) {
        if (!map[r.emp_id]) map[r.emp_id] = { full_name: r.full_name, days: {} };
        map[r.emp_id].days[r.day_of_week] = r;
      }
      setGrid(map);
    });
  }

  useEffect(load, [weekStart, employees]);

  async function decide(row, status, approvedType) {
    setBusyId(row.id); setErr('');
    try {
      await api.patch(`/api/availability/${row.id}/status`, { status, approved_type: approvedType });
      setChoosing(null);
      load();
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusyId(null);
    }
  }

  // Someone who offered both shifts: ask which to schedule before approving.
  function approve(row) {
    if (row.shift_type === 'both') { setErr(''); setChoosing(row); } else decide(row, 'approved');
  }

  const weekDates = DAY_NAMES.map((_, i) => {
    const d = new Date(weekStart + 'T00:00:00');
    d.setDate(d.getDate() + i);
    return d.toLocaleDateString(undefined, { month: 'numeric', day: 'numeric' });
  });

  const empList = employees.filter((e) => e.is_active);

  return (
    <div className="space-y-6">
      <div className="page-hero flex items-end justify-between flex-wrap gap-4">
        <div>
          <h1 className="section-title">Staff availability</h1>
          <p className="section-sub">Review submitted availability and approve shifts onto the schedule.</p>
        </div>
        <div className="flex items-center gap-2">
          <button className="btn-ghost" onClick={() => shiftWeek(-1)}>← Prev</button>
          <input type="date" aria-label="Week" className="input !w-auto" value={weekStart} onChange={(e) => e.target.value && setWeekStart(weekOf(e.target.value))} />
          <button className="btn-ghost" onClick={() => shiftWeek(1)}>Next →</button>
        </div>
      </div>

      {err && !choosing && <div className="rounded-xl bg-accent-red text-white text-sm font-semibold px-4 py-3">{err}</div>}

      <div className="card overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead>
            <tr className="text-left border-b border-white/10">
              <th className="py-3 px-3 text-cream/60 font-medium min-w-[140px]">Employee</th>
              {DAY_NAMES.map((name, i) => (
                <th key={i} className="py-3 px-3 text-cream/60 font-medium text-center min-w-[130px]">
                  <div>{name}</div>
                  <div className="text-xs font-normal text-cream/60">{weekDates[i]}</div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {empList.length === 0 && (
              <tr><td colSpan={8} className="py-10 text-center text-cream/60">No active employees.</td></tr>
            )}
            {empList.map((emp) => {
              const empData = grid[emp.id] || { days: {} };
              return (
                <tr key={emp.id} className="border-b border-white/10 last:border-0">
                  <td className="py-3 px-3 font-semibold text-cream align-top">{emp.full_name}</td>
                  {DAY_NAMES.map((_, i) => {
                    if (closed[i]) {
                      return (
                        <td key={i} className="py-3 px-3 text-center align-top bg-white/5">
                          <span className="text-cream/60 text-xs font-semibold">Closed</span>
                          {closed[i].label && <div className="text-cream/60 text-xs">{closed[i].label}</div>}
                        </td>
                      );
                    }
                    const day = empData.days[i];
                    if (!day) {
                      return (
                        <td key={i} className="py-3 px-3 text-center align-top">
                          <span className="text-cream/60 text-xs italic">Not set</span>
                        </td>
                      );
                    }
                    const avail = day.available === true || day.available === 1;
                    return (
                      <td key={i} className="py-3 px-3 text-center align-top">
                        {avail ? (
                          <div className="space-y-1.5">
                            <span className="inline-block px-2 py-0.5 rounded-full bg-accent-green/20 text-accent-green text-xs font-semibold">
                              {SHIFT_LABELS[day.shift_type] || 'Available'}
                            </span>
                            <div className="text-cream/60 text-xs">{shiftTimeLabel(day.shift_type, dateAt(weekStart, i))}</div>
                            {day.notes && <div className="text-cream/60 text-xs italic">{day.notes}</div>}
                            <div><Badge status={day.status} /></div>
                            {partialLabel(day) && <div className="text-cream text-xs font-semibold">{partialLabel(day)}</div>}
                            {day.status === 'pending' && (
                              <div className="flex items-center justify-center gap-1.5 pt-1">
                                <button
                                  disabled={busyId === day.id}
                                  onClick={() => approve(day)}
                                  className="text-xs px-2 py-1 rounded-full bg-accent-green/15 text-accent-green font-semibold hover:bg-accent-green/25 disabled:opacity-50"
                                >Approve</button>
                                <button
                                  disabled={busyId === day.id}
                                  onClick={() => decide(day, 'rejected')}
                                  className="text-xs px-2 py-1 rounded-full bg-red-400/15 text-red-300 font-semibold hover:bg-red-400/25 disabled:opacity-50"
                                >Reject</button>
                              </div>
                            )}
                            {day.status === 'approved' && (
                              <button
                                disabled={busyId === day.id}
                                onClick={() => decide(day, 'rejected')}
                                className="text-xs px-2 py-1 rounded-full border border-white/30 text-cream/60 hover:border-white/60 disabled:opacity-50"
                              >Revoke</button>
                            )}
                            {day.status === 'rejected' && (
                              <button
                                disabled={busyId === day.id}
                                onClick={() => approve(day)}
                                className="text-xs px-2 py-1 rounded-full border border-white/30 text-cream/60 hover:border-white/60 disabled:opacity-50"
                              >Approve anyway</button>
                            )}
                          </div>
                        ) : (
                          <span className="inline-block px-2 py-0.5 rounded-full bg-red-400/15 text-red-300 text-xs font-semibold">✗ Off</span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <Modal
        open={choosing !== null}
        onClose={() => setChoosing(null)}
        title="Which shift do you want to approve?"
        footer={<button className="btn-ghost" onClick={() => setChoosing(null)}>Cancel</button>}
      >
        {err && <div className="text-red-300 text-sm">{err}</div>}
        {choosing && (
          <>
            <p className="text-cream/70 text-sm">
              {choosing.full_name} is available for both lunch and dinner on{' '}
              {new Date(dateAt(choosing.week_start, choosing.day_of_week) + 'T00:00:00').toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}.
            </p>
            {choosing.notes && <p className="text-cream/70 text-sm italic">"{choosing.notes}"</p>}
            {[['lunch', 'Lunch only'], ['dinner', 'Dinner only'], ['both', 'Both lunch and dinner']].map(([type, label]) => (
              <button
                key={type}
                disabled={busyId === choosing.id}
                onClick={() => decide(choosing, 'approved', type)}
                className="w-full flex items-center justify-between gap-3 rounded-2xl border border-white/30 bg-charcoal-600 px-4 py-3 text-left text-cream hover:border-accent-light hover:bg-charcoal disabled:opacity-50"
              >
                <span className="font-semibold">{label}</span>
                <span className="text-sm text-cream/60 whitespace-nowrap">{shiftTimeLabel(type, dateAt(choosing.week_start, choosing.day_of_week))}</span>
              </button>
            ))}
          </>
        )}
      </Modal>
    </div>
  );
}

// ─── Employee view ────────────────────────────────────────────────────────────
const SHIFT_OPTIONS = [
  { value: null, label: 'Off' },
  { value: 'lunch', label: 'Lunch' },
  { value: 'dinner', label: 'Dinner' },
  { value: 'both', label: 'Both' },
];

function emptyDays() {
  return DAY_NAMES.map((_, i) => ({ day_of_week: i, shift_type: null, notes: '', status: null }));
}

function EmployeeAvailability() {
  const [weekStart, setWeekStart] = useState(isoDate(mondayOf()));
  const [days, setDays] = useState(emptyDays);
  const [saved, setSaved] = useState(false);
  const closed = useClosures(weekStart);

  useEffect(() => {
    api.get(`/api/availability/me?week_start=${weekStart}`).then((res) => {
      if (res.days && res.days.length) {
        const next = DAY_NAMES.map((_, i) => {
          const row = res.days.find((d) => d.day_of_week === i);
          return row
            ? { day_of_week: i, shift_type: row.available ? row.shift_type : null, notes: row.notes || '', status: row.status, approved_type: row.approved_type, saved_type: row.shift_type }
            : { day_of_week: i, shift_type: null, notes: '', status: null };
        });
        setDays(next);
      } else {
        setDays(emptyDays());
      }
    });
  }, [weekStart]);

  function update(i, patch) {
    setDays((d) => d.map((row, idx) => idx === i ? { ...row, ...patch } : row));
  }

  async function save() {
    setSaved(false);
    await api.post('/api/availability', {
      week_start: weekStart,
      days: days.filter((d) => !closed[d.day_of_week]).map(({ day_of_week, shift_type, notes }) => ({ day_of_week, shift_type, notes })),
    });
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
    // Refresh so any status reset (e.g. from a changed selection) shows immediately.
    api.get(`/api/availability/me?week_start=${weekStart}`).then((res) => {
      if (res.days && res.days.length) {
        setDays(DAY_NAMES.map((_, i) => {
          const row = res.days.find((d) => d.day_of_week === i);
          return row
            ? { day_of_week: i, shift_type: row.available ? row.shift_type : null, notes: row.notes || '', status: row.status, approved_type: row.approved_type, saved_type: row.shift_type }
            : { day_of_week: i, shift_type: null, notes: '', status: null };
        }));
      }
    });
  }

  return (
    <div className="space-y-6 [&>*:not(.page-hero)]:max-w-3xl">
      <div className="page-hero">
        <h1 className="section-title">My availability</h1>
        <p className="section-sub">Pick lunch, dinner, or both for each day the manager can schedule you. Times are set automatically.</p>
      </div>

      <div className="card">
        <div className="flex items-end justify-between flex-wrap gap-3 mb-4">
          <div>
            <label className="text-cream/70 text-sm font-medium block mb-1">Week starting</label>
            <input type="date" aria-label="Week" className="input !w-auto" value={weekStart} onChange={(e) => e.target.value && setWeekStart(weekOf(e.target.value))} />
          </div>
          {saved && <span className="badge-green">Saved ✓</span>}
        </div>

        <div className="space-y-2">
          {days.map((row, i) => closed[i] ? (
            <div key={i} className="grid grid-cols-12 gap-2 items-center bg-white/5 rounded-2xl px-3 py-3">
              <div className="col-span-3 sm:col-span-2 font-display text-lg text-cream/60">{DAY_NAMES[i]}</div>
              <div className="col-span-9 sm:col-span-10 text-sm font-semibold text-cream/60">
                Closed{closed[i].label ? `: ${closed[i].label}` : ''}
              </div>
            </div>
          ) : (
            <div key={i} className="grid grid-cols-12 gap-2 items-center bg-charcoal-600 rounded-2xl px-3 py-3">
              <div className="col-span-3 sm:col-span-2 font-display text-lg text-cream">{DAY_NAMES[i]}</div>

              <div className="col-span-9 sm:col-span-4 flex flex-wrap gap-1.5">
                {SHIFT_OPTIONS.map((opt) => (
                  <button
                    key={opt.label}
                    type="button"
                    onClick={() => update(i, { shift_type: opt.value })}
                    className={`text-xs px-3 py-1.5 rounded-full border transition
                      ${row.shift_type === opt.value
                        ? 'bg-accent-orange text-white border-accent-orange'
                        : 'border-white/30 text-cream/60 hover:border-white/60'}`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div className="col-span-6 sm:col-span-2 text-xs text-cream/60">
                {row.shift_type ? shiftTimeLabel(row.shift_type, dateAt(weekStart, i)) : '—'}
                {row.shift_type === row.saved_type && partialLabel(row) && (
                  <div className="text-cream font-semibold">Approved: {partialLabel(row)}</div>
                )}
              </div>

              <input
                className="input col-span-6 sm:col-span-2 disabled:opacity-50"
                placeholder="Notes" disabled={!row.shift_type}
                value={row.notes || ''} onChange={(e) => update(i, { notes: e.target.value })}
              />

              <div className="col-span-12 sm:col-span-2 flex justify-end">
                {row.status && <Badge status={row.status} />}
              </div>
            </div>
          ))}
        </div>

        <div className="mt-6 flex justify-end">
          <button className="btn-primary" onClick={save}>Submit availability</button>
        </div>
      </div>
    </div>
  );
}

// ─── Root export ──────────────────────────────────────────────────────────────
export default function Availability() {
  const { user } = useAuth();
  return user?.role === 'admin' ? <AdminAvailability /> : <EmployeeAvailability />;
}
