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
    <div className={`rounded-[20px] bg-charcoal-700 px-3 py-5 flex flex-col items-center justify-center text-center ${className}`}>
      <div className="text-cream/70 text-[15px] font-semibold">Closed</div>
      {label && <div className="text-cream/60 text-[13px] mt-1 break-words max-w-full">{label}</div>}
    </div>
  );
}

function initials(name) {
  const parts = (name || '').trim().split(/\s+/);
  return ((parts[0]?.[0] || '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
}

// One person in a lunch or dinner block. Managers can tap it to edit.
function ShiftRow({ shift: s, section, usual, dinner, isAdmin, busy, onEdit, onRespond }) {
  const pending = s.employee_approval === 'pending';
  const times = sectionTimes(s, section);
  const soft = dinner ? 'text-white' : 'text-cream/70';
  const Row = isAdmin ? 'button' : 'div';
  return (
    <div>
      <Row
        {...(isAdmin ? { onClick: onEdit } : {})}
        className={`w-full text-left flex items-start gap-2.5 rounded-[10px] py-1.5 ${isAdmin ? (dinner ? 'hover:bg-black/20' : 'hover:bg-white/5') : ''}`}
      >
        <span aria-hidden="true" className={`shrink-0 w-9 h-9 rounded-full text-[13px] font-bold inline-flex lg:hidden 2xl:inline-flex items-center justify-center ${dinner ? 'bg-charcoal text-white' : 'bg-accent-light text-charcoal'}`}>
          {initials(s.full_name)}
        </span>
        <span className="min-w-0">
          <span className="block text-[15px] leading-snug font-semibold break-words">{s.full_name}</span>
          <span className={`block text-[13px] ${soft}`}>{s.position || s.role_name || 'No position'} · {sectionHours(s, section).toFixed(1)}h</span>
          {times !== usual && <span className={`block text-[13px] font-semibold ${soft}`}>{times}</span>}
          {pending && (
            <span className="inline-block mt-1 px-2 py-0.5 rounded-md bg-white text-charcoal text-xs font-semibold">
              {isAdmin ? 'Waiting for OK' : 'Needs your OK'}
            </span>
          )}
        </span>
      </Row>
      {pending && !isAdmin && (
        <div className="pb-2 space-y-2">
          <p className="text-[13px]">Manager assigned you this shift on a day you're off.{s.shift_type === 'both' && ' Your answer covers both lunch and dinner.'}</p>
          <div className="flex flex-wrap gap-2">
            <button disabled={busy} onClick={() => onRespond('approved')} className="px-4 py-2 rounded-[10px] bg-white text-charcoal text-sm font-semibold disabled:opacity-50">Approve</button>
            <button disabled={busy} onClick={() => onRespond('rejected')} className="px-4 py-2 rounded-[10px] border border-white text-white text-sm font-semibold disabled:opacity-50">Reject</button>
          </div>
        </div>
      )}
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
      <div className="page-hero flex items-end justify-between flex-wrap gap-4">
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

      {/* Subgrid keeps lunch and dinner lined up across all days */}
      <div className="grid grid-cols-1 lg:grid-cols-7 lg:grid-rows-[auto_auto_1fr] gap-x-3 gap-y-8 lg:gap-y-0">
        {days.map((d) => {
          const closed = closures[d.iso];
          const dayShifts = grouped[d.iso] || [];
          return (
          <div key={d.iso} className="min-w-0 lg:row-span-3 lg:grid lg:grid-cols-[minmax(0,1fr)] lg:grid-rows-subgrid">
            <div className="mb-3">
              <div className="flex items-end justify-between gap-2">
                <div>
                  <div className="text-cream/80 text-sm">{d.label}</div>
                  <div className="font-display font-semibold text-3xl leading-tight">{d.day} <span className="text-base text-cream/70 lg:hidden xl:inline">{d.month}</span></div>
                </div>
                {isAdmin && !closed && (
                  <button onClick={() => startClose(d.iso)} className="pb-1 text-xs whitespace-nowrap text-cream/70 underline underline-offset-2 hover:text-cream">Close day</button>
                )}
                {isAdmin && closed && !closed.permanent && (
                  <button onClick={() => reopen(d.iso)} className="pb-1 text-xs text-cream/70 underline underline-offset-2 hover:text-cream">Reopen</button>
                )}
              </div>
              {/* Shifts saved before the day was closed stay visible below this */}
              {closed && dayShifts.length > 0 && <ClosedNotice label={closed.label} className="mt-3" />}
            </div>
            {closed && !dayShifts.length && <ClosedNotice label={closed.label} className="lg:row-span-2" />}
            {(!closed || dayShifts.length > 0) && SECTIONS.map((section) => {
              const shifts = dayShifts.filter((s) => inSection(s, section.value));
              // Staff only see their own shifts, so a dinner they don't work stays plain.
              const dinner = section.value === 'dinner' && (isAdmin || shifts.length > 0);
              const usual = shiftTimeLabel(section.value, d.iso);
              return (
                <section key={section.value} className={`rounded-[20px] p-3.5 min-w-0 ${section.value === 'dinner' ? 'mt-3' : ''} ${dinner ? 'bg-accent-orange' : 'bg-charcoal-700'}`}>
                  <h2 className={`font-sans text-[15px] font-semibold ${dinner ? 'text-white' : 'text-accent-light'}`}>{section.label}</h2>
                  <div className={`text-[13px] ${dinner ? 'text-white' : 'text-cream/70'}`}>{usual}</div>
                  <div className="mt-3 space-y-1">
                    {shifts.map((s) => (
                      <ShiftRow
                        key={s.id} shift={s} section={section.value} usual={usual} dinner={dinner}
                        isAdmin={isAdmin} busy={busyId === s.id}
                        onEdit={() => startEdit(s)} onRespond={(decision) => respond(s.id, decision)}
                      />
                    ))}
                    {!shifts.length && !isAdmin && (
                      <div className={`text-[13px] ${dinner ? 'text-white' : 'text-cream/60'}`}>No shift</div>
                    )}
                    {isAdmin && !closed && (
                      <button
                        onClick={() => startNew(d.iso, section.value)}
                        aria-label={`Add ${section.label.toLowerCase()} shift on ${d.label} ${d.day}`}
                        className={`w-full rounded-[10px] py-2 text-[13px] font-medium ${dinner ? 'text-white hover:bg-black/20' : 'text-cream/70 hover:text-cream hover:bg-white/5'}`}
                      >+ Add</button>
                    )}
                  </div>
                </section>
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
        {closeErr && <div className="text-red-300 text-sm mb-3">{closeErr}</div>}
        {(grouped[closing] || []).length > 0 && (
          <div className="text-sm text-white font-semibold bg-accent-orange rounded-xl px-3 py-2 mb-3">
            Already scheduled: {[...new Set(grouped[closing].map((s) => s.full_name))].join(', ')}. Their shifts that day will be removed and they will be notified.
          </div>
        )}
        <label className="text-cream/70 text-sm font-medium block mb-1">Reason (optional, staff will see it)</label>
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
        {shiftErr && <div className="text-red-300 text-sm mb-3">{shiftErr}</div>}
        {editing && editing !== 'new' && editing.employee_approval === 'pending' && (
          <div className="text-sm text-white font-semibold bg-accent-orange rounded-xl px-3 py-2 mb-3">
            This shift is still awaiting the employee's approval — they marked themselves off that day.
          </div>
        )}
        <div className="grid grid-cols-2 gap-3">
          <div className="col-span-2">
            <label className="text-cream/70 text-sm font-medium block mb-1">Employee</label>
            <select className="input" value={form.employee_id || ''} onChange={(e) => setForm({...form, employee_id: Number(e.target.value)})}>
              <option value="">— Select —</option>
              {employees.map((e) => <option key={e.id} value={e.id}>{e.full_name} ({e.role_name || 'staff'})</option>)}
            </select>
          </div>
          <div>
            <label className="text-cream/70 text-sm font-medium block mb-1">Date</label>
            <input type="date" className="input" value={form.shift_date} onChange={(e) => setForm({...form, shift_date: e.target.value})} />
          </div>
          <div>
            <label className="text-cream/70 text-sm font-medium block mb-1">Position</label>
            <select className="input" value={form.position} onChange={(e) => setForm({...form, position: e.target.value})}>
              <option value="">— Select position —</option>
              {positionOptions(form.position).map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </div>
          <div className="col-span-2">
            <label className="text-cream/70 text-sm font-medium block mb-1">Shift</label>
            <div className="flex flex-wrap gap-1.5">
              {SHIFT_TYPES.map((t) => (
                <button
                  key={t.value} type="button"
                  onClick={() => setForm({ ...form, shift_type: t.value })}
                  className={`text-xs px-3 py-1.5 rounded-full border transition
                    ${form.shift_type === t.value ? 'bg-accent-orange text-white border-accent-orange' : 'border-white/30 text-cream/60 hover:border-white/60'}`}
                >
                  {t.label}
                </button>
              ))}
            </div>
            {form.shift_date && form.shift_type && (
              <div className="text-cream/60 text-xs mt-1.5">
                {shiftTimeLabel(form.shift_type, form.shift_date)}
              </div>
            )}
          </div>
          <div>
            <label className="text-cream/70 text-sm font-medium block mb-1">Break hours (max 12)</label>
            <input type="number" min="0" max="12" className="input" value={form.break_hours}
              onChange={(e) => setForm({...form, break_hours: Math.max(0, Math.min(12, Number(e.target.value)))})} />
          </div>
          <div>
            <label className="text-cream/70 text-sm font-medium block mb-1">Break minutes (max 59)</label>
            <input type="number" min="0" max="59" className="input" value={form.break_mins}
              onChange={(e) => setForm({...form, break_mins: Math.max(0, Math.min(59, Number(e.target.value)))})} />
          </div>
          <div className="col-span-2">
            <label className="text-cream/70 text-sm font-medium block mb-1">Notes</label>
            <input className="input" value={form.notes} onChange={(e) => setForm({...form, notes: e.target.value})} />
          </div>
        </div>
      </Modal>
    </div>
  );
}
