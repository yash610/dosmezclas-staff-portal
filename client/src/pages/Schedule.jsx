import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { addDays, initialWeek, isoDate, mondayOf, weekDays, hoursBetween, shiftTimeLabel, lunchEndFor, timeRange } from '../lib/dates.js';
import Modal from '../components/Modal.jsx';
import { positionOptions } from '../lib/positions.js';

const SHIFT_TYPES = [
  { value: 'lunch', label: 'Lunch' },
  { value: 'dinner', label: 'Dinner' },
  { value: 'both', label: 'Both' },
];

// The two halves of the day shown as separate sections on the schedule.
const SECTIONS = [
  { value: 'lunch', label: 'Lunch' },
  { value: 'dinner', label: 'Dinner' },
];

// A "both" shift is one record, but it appears in both sections. Older shifts
// saved without a type are placed by their start time.
function inSection(shift, section) {
  if (shift.shift_type === 'both') return true;
  const type = shift.shift_type || ((shift.start_time || '') < lunchEndFor(shift.shift_date) ? 'lunch' : 'dinner');
  return type === section;
}

// Hours to show on a card. For a "both" shift the two cards add up to the
// shift's real total, with the break taken from the dinner half.
function sectionHours(shift, section) {
  const total = hoursBetween(shift.start_time, shift.end_time, shift.break_minutes);
  if (shift.shift_type !== 'both') return total;
  const lunch = Math.min(total, hoursBetween(shift.start_time, lunchEndFor(shift.shift_date)));
  return section === 'lunch' ? lunch : total - lunch;
}

// The part of the shift to show in a section, from its saved times.
function sectionTimes(shift, section) {
  const change = lunchEndFor(shift.shift_date);
  if (shift.shift_type !== 'both') return timeRange(shift.start_time, shift.end_time);
  return section === 'lunch' ? timeRange(shift.start_time, change) : timeRange(change, shift.end_time);
}

const blankShift = {
  employee_id: '', shift_date: '', shift_type: 'dinner',
  break_hours: 0, break_mins: 0, position: '', notes: '',
};

function ClosedNotice({ label, className }) {
  return (
    <div className={`rounded-2xl border border-white/10 bg-black/20 px-2 py-4 flex flex-col items-center justify-center text-center ${className}`}>
      <div className="text-cream/70 text-sm font-bold uppercase tracking-wider">Closed</div>
      {label && <div className="text-cream/50 text-xs mt-1 break-words max-w-full">{label}</div>}
    </div>
  );
}

export default function Schedule() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const [searchParams] = useSearchParams();
  const [weekStart, setWeekStart] = useState(() => initialWeek(searchParams));
  const [data, setData] = useState({ shifts: [] });
  const [employees, setEmployees] = useState([]);
  const [editing, setEditing] = useState(null); // shift object | 'new' | null
  const [form, setForm] = useState(blankShift);
  const [shiftErr, setShiftErr] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [closures, setClosures] = useState({}); // ISO date -> { label, permanent }
  const [closing, setClosing] = useState(null); // ISO date being marked closed
  const [closeLabel, setCloseLabel] = useState('');
  const [closeErr, setCloseErr] = useState('');

  function load() {
    api.get(`/api/schedules?week=${weekStart}`).then(setData);
    api.get(`/api/closures?week=${weekStart}`)
      .then((res) => setClosures(Object.fromEntries((res.days || []).map((c) => [c.date, c]))))
      .catch(() => {});
  }
  useEffect(() => { load(); }, [weekStart]);
  useEffect(() => { if (isAdmin) api.get('/api/employees').then(setEmployees); }, [isAdmin]);

  const days = weekDays(weekStart);
  const grouped = useMemo(() => {
    const map = {};
    for (const d of days) map[d.iso] = [];
    for (const s of data.shifts || []) (map[s.shift_date] = map[s.shift_date] || []).push(s);
    return map;
  }, [data, weekStart]);

  function shiftWeek(delta) {
    setWeekStart(isoDate(addDays(new Date(weekStart + 'T00:00:00'), delta * 7)));
  }

  function startNew(dateIso, shiftType = 'dinner') {
    // From the top button, start on the next open day of the week being viewed.
    const open = days.filter((d) => !closures[d.iso]);
    const firstOpen = open.find((d) => d.iso >= isoDate()) || open[0] || days[0];
    setForm({ ...blankShift, shift_date: dateIso || firstOpen.iso, employee_id: employees[0]?.id || '', shift_type: shiftType });
    setEditing('new'); setShiftErr('');
  }
  function startEdit(s) {
    const bm = s.break_minutes || 0;
    setForm({
      employee_id: s.employee_id, shift_date: s.shift_date,
      shift_type: s.shift_type || 'dinner',
      break_hours: Math.floor(bm / 60), break_mins: bm % 60,
      position: s.position || '', notes: s.notes || '',
    });
    setEditing(s); setShiftErr('');
  }
  async function save() {
    setShiftErr('');
    if (form.break_mins > 59) { setShiftErr('Break minutes cannot exceed 59.'); return; }
    if (form.break_hours > 12) { setShiftErr('Break hours cannot exceed 12.'); return; }
    if (!form.employee_id || !form.shift_date || !form.shift_type) { setShiftErr('Employee, date, and shift type are required.'); return; }
    const payload = { ...form, break_minutes: form.break_hours * 60 + form.break_mins };
    delete payload.break_hours; delete payload.break_mins;
    try {
      if (editing === 'new') {
        await api.post('/api/schedules', payload);
      } else {
        await api.patch(`/api/schedules/${editing.id}`, payload);
      }
      setEditing(null); load();
    } catch (e) { setShiftErr(e.message); }
  }

  function startClose(iso) { setClosing(iso); setCloseLabel(''); setCloseErr(''); }
  async function confirmClose() {
    setCloseErr('');
    try {
      await api.post('/api/closures', {
        date: closing, label: closeLabel, remove_shifts: (grouped[closing] || []).length > 0,
      });
      setClosing(null); load();
    } catch (e) { setCloseErr(e.message); load(); }
  }
  async function reopen(iso) {
    if (!confirm('Reopen this day? Removed shifts are not restored.')) return;
    await api.del(`/api/closures/${iso}`);
    load();
  }
  async function remove() {
    if (!confirm('Delete this shift?')) return;
    await api.del(`/api/schedules/${editing.id}`);
    setEditing(null); load();
  }

  async function respond(shiftId, decision) {
    setBusyId(shiftId);
    try {
      await api.patch(`/api/schedules/${shiftId}/employee-approval`, { decision });
      load();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between flex-wrap gap-3">
        <div>
          <h1 className="section-title">{isAdmin ? 'Weekly schedule' : 'My week'}</h1>
          <p className="section-sub">Week of {new Date(weekStart + 'T00:00:00').toLocaleDateString(undefined, { month:'long', day:'numeric', year:'numeric' })}</p>
        </div>
        <div className="flex items-center gap-2">
          <button className="btn-ghost" onClick={() => shiftWeek(-1)}>← Prev</button>
          <button className="btn-ghost" onClick={() => setWeekStart(isoDate(mondayOf()))}>Today</button>
          <button className="btn-ghost" onClick={() => shiftWeek(1)}>Next →</button>
          {isAdmin && <button className="btn-primary" onClick={() => startNew()}>+ Add shift</button>}
        </div>
      </div>

      {/* Subgrid keeps the lunch/dinner divider at the same height across all days */}
      <div className="grid grid-cols-1 md:grid-cols-7 md:grid-rows-[auto_auto_1fr] gap-3 md:gap-y-0">
        {days.map((d) => {
          const closed = closures[d.iso];
          const dayShifts = grouped[d.iso] || [];
          return (
          <div key={d.iso} className="card-dark md:p-3 md:row-span-3 md:grid md:grid-cols-[minmax(0,1fr)] md:grid-rows-subgrid">
            <div>
            <div className="flex items-baseline justify-between mb-2">
              <div>
                <div className="text-cream/60 text-xs uppercase tracking-wider">{d.label}</div>
                <div className="font-display text-2xl text-cream">{d.day}</div>
              </div>
              <div className="text-right">
                <div className="text-cream/40 text-xs">{d.month}</div>
                {isAdmin && !closed && (
                  <button onClick={() => startClose(d.iso)} className="mt-1 text-[11px] text-cream/50 underline underline-offset-2 hover:text-cream">Close day</button>
                )}
                {isAdmin && closed && !closed.permanent && (
                  <button onClick={() => reopen(d.iso)} className="mt-1 text-[11px] text-cream/50 underline underline-offset-2 hover:text-cream">Reopen</button>
                )}
              </div>
            </div>
            {/* Shifts saved before the day was closed stay visible below this */}
            {closed && dayShifts.length > 0 && <ClosedNotice label={closed.label} className="mb-3" />}
            </div>
            {closed && !dayShifts.length && <ClosedNotice label={closed.label} className="md:row-span-2" />}
            {(!closed || dayShifts.length > 0) && SECTIONS.map((section) => {
              const shifts = dayShifts.filter((s) => inSection(s, section.value));
              return (
                <div
                  key={section.value}
                  className={section.value === 'dinner' ? 'mt-3 pt-3 border-t-2 border-accent-orange/50' : ''}
                >
                  <div className="text-accent-orange text-[11px] font-bold uppercase tracking-wider mb-2">{section.label}</div>
                  <div className="space-y-2">
                  {shifts.map((s) => {
                    const isBoth = s.shift_type === 'both';
                    const pending = s.employee_approval === 'pending';
                    return (
                      <div
                        key={s.id}
                        className={`rounded-2xl transition ${pending ? 'border-2 border-dashed border-accent-orange/60 bg-cream/60' : 'bg-cream shadow-warm'}`}
                      >
                        <button
                          onClick={() => isAdmin && startEdit(s)}
                          className={`block w-full text-left p-3 ${isAdmin ? 'hover:scale-[1.01]' : 'cursor-default'} ${pending ? 'text-clay/60' : 'text-clay'}`}
                        >
                          <div className="font-semibold text-sm break-words">{s.full_name}</div>
                          <div className="text-clay/60 text-xs">{s.position || s.role_name || '—'}</div>
                          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                            <span className="text-xs font-semibold whitespace-nowrap">
                              {sectionTimes(s, section.value)}
                            </span>
                            <span className="text-[10px] px-2 py-0.5 rounded-full bg-accent-orange/20 text-accent-orange font-semibold whitespace-nowrap">
                              {sectionHours(s, section.value).toFixed(1)}h
                            </span>
                          </div>
                        </button>
                        {pending && (
                          <div className="px-3 pb-3">
                            {isAdmin ? (
                              <div className="border-t border-clay/10 pt-2">
                                <span className="inline-block px-2 py-0.5 rounded-full bg-accent-orange text-white text-[10px] font-bold uppercase tracking-wide">
                                  Awaiting employee approval
                                </span>
                              </div>
                            ) : (
                              <div className="border-t border-clay/10 pt-2 space-y-1.5">
                                <span className="inline-block px-2 py-0.5 rounded-full bg-accent-orange text-white text-[10px] font-bold uppercase tracking-wide">
                                  Needs your approval
                                </span>
                                <div className="text-xs text-clay font-medium">Manager assigned you this shift on a day you're off.{isBoth && ' Your answer covers both lunch and dinner.'}</div>
                                <div className="flex flex-wrap gap-1.5">
                                  <button
                                    disabled={busyId === s.id}
                                    onClick={() => respond(s.id, 'approved')}
                                    className="text-xs px-3 py-1.5 rounded-full bg-accent-green text-white font-bold hover:opacity-90 disabled:opacity-50"
                                  >Approve</button>
                                  <button
                                    disabled={busyId === s.id}
                                    onClick={() => respond(s.id, 'rejected')}
                                    className="text-xs px-3 py-1.5 rounded-full bg-accent-red text-white font-bold hover:opacity-90 disabled:opacity-50"
                                  >Reject</button>
                                </div>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                  {isAdmin && !closed && (
                    <button
                      onClick={() => startNew(d.iso, section.value)}
                      className="w-full rounded-2xl py-2 text-cream/40 hover:text-cream hover:bg-white/5 text-xs"
                    >+ Add</button>
                  )}
                  {!shifts.length && !isAdmin && (
                    <div className="text-cream/40 text-xs italic">No shift</div>
                  )}
                  </div>
                </div>
              );
            })}
          </div>
          );
        })}
      </div>

      <Modal
        open={closing !== null}
        onClose={() => setClosing(null)}
        title={closing ? `Close ${new Date(closing + 'T00:00:00').toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}` : ''}
        footer={<>
          <button className="btn-ghost" onClick={() => setClosing(null)}>Cancel</button>
          <button className="btn-danger" onClick={confirmClose}>
            {(grouped[closing] || []).length ? 'Close day and remove shifts' : 'Close day'}
          </button>
        </>}
      >
        {closeErr && <div className="text-accent-red text-sm mb-3">{closeErr}</div>}
        {(grouped[closing] || []).length > 0 && (
          <div className="text-sm text-white font-semibold bg-accent-orange rounded-xl px-3 py-2 mb-3">
            Already scheduled: {[...new Set(grouped[closing].map((s) => s.full_name))].join(', ')}. Their shifts that day will be removed and they will be notified.
          </div>
        )}
        <label className="text-clay/70 text-sm font-medium block mb-1">Reason (optional, staff will see it)</label>
        <input className="input" maxLength={60} placeholder="Christmas, Thanksgiving, July 4th" value={closeLabel} onChange={(e) => setCloseLabel(e.target.value)} />
      </Modal>

      <Modal
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={editing === 'new' ? 'New shift' : 'Edit shift'}
        footer={<>
          {editing && editing !== 'new' && (
            <button className="btn-danger mr-auto" onClick={remove}>Delete</button>
          )}
          <button className="btn-ghost" onClick={() => setEditing(null)}>Cancel</button>
          <button className="btn-primary" onClick={save}>Save</button>
        </>}
      >
        {shiftErr && <div className="text-accent-red text-sm mb-3">{shiftErr}</div>}
        {editing && editing !== 'new' && editing.employee_approval === 'pending' && (
          <div className="text-sm text-white font-semibold bg-accent-orange rounded-xl px-3 py-2 mb-3">
            This shift is still awaiting the employee's approval — they marked themselves off that day.
          </div>
        )}
        <div className="grid grid-cols-2 gap-3">
          <div className="col-span-2">
            <label className="text-clay/70 text-sm font-medium block mb-1">Employee</label>
            <select className="input" value={form.employee_id || ''} onChange={(e) => setForm({...form, employee_id: Number(e.target.value)})}>
              <option value="">— Select —</option>
              {employees.map((e) => <option key={e.id} value={e.id}>{e.full_name} ({e.role_name || 'staff'})</option>)}
            </select>
          </div>
          <div>
            <label className="text-clay/70 text-sm font-medium block mb-1">Date</label>
            <input type="date" className="input" value={form.shift_date} onChange={(e) => setForm({...form, shift_date: e.target.value})} />
          </div>
          <div>
            <label className="text-clay/70 text-sm font-medium block mb-1">Position</label>
            <select className="input" value={form.position} onChange={(e) => setForm({...form, position: e.target.value})}>
              <option value="">— Select position —</option>
              {positionOptions(form.position).map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </div>
          <div className="col-span-2">
            <label className="text-clay/70 text-sm font-medium block mb-1">Shift</label>
            <div className="flex flex-wrap gap-1.5">
              {SHIFT_TYPES.map((t) => (
                <button
                  key={t.value} type="button"
                  onClick={() => setForm({ ...form, shift_type: t.value })}
                  className={`text-xs px-3 py-1.5 rounded-full border transition
                    ${form.shift_type === t.value ? 'bg-clay text-cream border-clay' : 'border-clay/20 text-clay/60 hover:border-clay/50'}`}
                >
                  {t.label}
                </button>
              ))}
            </div>
            {form.shift_date && form.shift_type && (
              <div className="text-clay/50 text-xs mt-1.5">
                {shiftTimeLabel(form.shift_type, form.shift_date)}
              </div>
            )}
          </div>
          <div>
            <label className="text-clay/70 text-sm font-medium block mb-1">Break hours (max 12)</label>
            <input type="number" min="0" max="12" className="input" value={form.break_hours}
              onChange={(e) => setForm({...form, break_hours: Math.max(0, Math.min(12, Number(e.target.value)))})} />
          </div>
          <div>
            <label className="text-clay/70 text-sm font-medium block mb-1">Break minutes (max 59)</label>
            <input type="number" min="0" max="59" className="input" value={form.break_mins}
              onChange={(e) => setForm({...form, break_mins: Math.max(0, Math.min(59, Number(e.target.value)))})} />
          </div>
          <div className="col-span-2">
            <label className="text-clay/70 text-sm font-medium block mb-1">Notes</label>
            <input className="input" value={form.notes} onChange={(e) => setForm({...form, notes: e.target.value})} />
          </div>
        </div>
      </Modal>
    </div>
  );
}
