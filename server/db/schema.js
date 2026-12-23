// Schema written to work on both SQLite and PostgreSQL.
// We branch on engine for the small handful of incompatible details
// (autoincrement, boolean defaults, IF NOT EXISTS on triggers, etc.).

const db = require('./index');
const { POSITIONS } = require('../lib/positions');
const { NEW_HOURS_FROM, computeShiftTimes, mondayOfIso } = require('../lib/shiftTimes');

const isPg = db.client === 'pg';

const pkAuto = isPg ? 'SERIAL PRIMARY KEY' : 'INTEGER PRIMARY KEY AUTOINCREMENT';
const bool = isPg ? 'BOOLEAN' : 'INTEGER';
const boolTrue  = isPg ? 'TRUE' : '1';
const now = isPg ? 'CURRENT_TIMESTAMP' : "(datetime('now'))";

const statements = [
  `CREATE TABLE IF NOT EXISTS roles (
    id ${pkAuto},
    name TEXT NOT NULL UNIQUE
  )`,

  `CREATE TABLE IF NOT EXISTS users (
    id ${pkAuto},
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('admin','employee')),
    is_active ${bool} NOT NULL DEFAULT ${boolTrue},
    created_at TIMESTAMP DEFAULT ${now}
  )`,

  `CREATE TABLE IF NOT EXISTS employees (
    id ${pkAuto},
    user_id INTEGER UNIQUE REFERENCES users(id) ON DELETE CASCADE,
    full_name TEXT NOT NULL,
    phone TEXT,
    role_id INTEGER REFERENCES roles(id),
    hourly_rate REAL DEFAULT 0,
    hire_date TEXT,
    is_active ${bool} NOT NULL DEFAULT ${boolTrue},
    notes TEXT
  )`,

  `CREATE TABLE IF NOT EXISTS schedules (
    id ${pkAuto},
    employee_id INTEGER NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    shift_date TEXT NOT NULL,
    shift_type TEXT,
    start_time TEXT NOT NULL,
    end_time TEXT NOT NULL,
    break_minutes INTEGER DEFAULT 0,
    position TEXT,
    notes TEXT,
    status TEXT NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled','completed','cancelled','swapped')),
    employee_approval TEXT,
    created_at TIMESTAMP DEFAULT ${now}
  )`,

  `CREATE INDEX IF NOT EXISTS idx_schedules_employee_date ON schedules(employee_id, shift_date)`,
  `CREATE INDEX IF NOT EXISTS idx_schedules_date ON schedules(shift_date)`,

  `CREATE TABLE IF NOT EXISTS availability (
    id ${pkAuto},
    employee_id INTEGER NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    week_start TEXT NOT NULL,
    day_of_week INTEGER NOT NULL CHECK (day_of_week BETWEEN 0 AND 6),
    available ${bool} NOT NULL DEFAULT ${boolTrue},
    shift_type TEXT,
    start_time TEXT,
    end_time TEXT,
    notes TEXT,
    status TEXT NOT NULL DEFAULT 'pending',
    schedule_id INTEGER REFERENCES schedules(id) ON DELETE SET NULL,
    UNIQUE (employee_id, week_start, day_of_week)
  )`,

  `CREATE TABLE IF NOT EXISTS shift_requests (
    id ${pkAuto},
    requester_id INTEGER NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    type TEXT NOT NULL CHECK (type IN ('transfer','extra')),
    schedule_id INTEGER REFERENCES schedules(id) ON DELETE SET NULL,
    shift_date TEXT,
    start_time TEXT,
    end_time TEXT,
    position TEXT,
    reason TEXT,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
    decided_by INTEGER REFERENCES users(id),
    decided_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT ${now}
  )`,

  `CREATE TABLE IF NOT EXISTS time_logs (
    id ${pkAuto},
    schedule_id INTEGER REFERENCES schedules(id) ON DELETE CASCADE,
    employee_id INTEGER NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    clock_in TIMESTAMP,
    clock_out TIMESTAMP,
    break_minutes INTEGER DEFAULT 0,
    notes TEXT
  )`,

  // Forgot-password links. Times are ISO strings so both engines compare them.
  `CREATE TABLE IF NOT EXISTS password_resets (
    id ${pkAuto},
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash TEXT NOT NULL UNIQUE,
    expires_at TEXT NOT NULL,
    used_at TEXT,
    created_at TEXT NOT NULL
  )`,

  // One-off closures such as holidays. Mondays are always closed (lib/closures.js).
  `CREATE TABLE IF NOT EXISTS closed_days (
    closed_date TEXT PRIMARY KEY,
    label TEXT,
    created_at TIMESTAMP DEFAULT ${now}
  )`,

  `CREATE TABLE IF NOT EXISTS notifications (
    id ${pkAuto},
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    type TEXT NOT NULL,
    message TEXT NOT NULL,
    link TEXT,
    ref TEXT,
    read_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT ${now}
  )`,

  `CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, id)`,
];

// Adds a column to an already-existing table. Safe to call every time
// migrate() runs — if the column is already there this just fails quietly,
// which is how we upgrade a live database without a real migration tool.
async function addColumnIfMissing(table, columnDef) {
  try {
    await db.exec(`ALTER TABLE ${table} ADD COLUMN ${columnDef}`);
  } catch (_) {
    // Column already exists — nothing to do.
  }
}

// Moves shifts and availability already saved for dates on or after the hours
// change onto the new hours. Only rows still on the old start times (10:00 or
// 15:00, which the new hours never use) match, so later runs find nothing.
async function applyNewHours() {
  const outdated = `shift_type IN ('lunch','dinner','both') AND start_time IN ('10:00','15:00')`;
  const shifts = await db.query(
    `SELECT id, shift_date, shift_type FROM schedules WHERE shift_date >= $1 AND ${outdated}`,
    [NEW_HOURS_FROM],
  );
  for (const s of shifts) {
    const t = computeShiftTimes(s.shift_date, s.shift_type);
    await db.run(`UPDATE schedules SET start_time=$1, end_time=$2 WHERE id=$3`, [t.start_time, t.end_time, s.id]);
  }

  const days = await db.query(
    `SELECT id, week_start, day_of_week, shift_type FROM availability WHERE week_start >= $1 AND ${outdated}`,
    [mondayOfIso(NEW_HOURS_FROM)],
  );
  for (const a of days) {
    const d = new Date(a.week_start + 'T00:00:00Z');
    d.setUTCDate(d.getUTCDate() + a.day_of_week);
    const iso = d.toISOString().slice(0, 10);
    if (iso < NEW_HOURS_FROM) continue;
    const t = computeShiftTimes(iso, a.shift_type);
    await db.run(`UPDATE availability SET start_time=$1, end_time=$2 WHERE id=$3`, [t.start_time, t.end_time, a.id]);
  }
}

async function migrate() {
  for (const sql of statements) {
    await db.exec(sql);
  }

  // Upgrade path for databases created before shift-type-based scheduling.
  // No-ops on a fresh install since these columns are already in the
  // CREATE TABLE statements above.
  await addColumnIfMissing('availability', 'shift_type TEXT');
  await addColumnIfMissing('availability', `status TEXT NOT NULL DEFAULT 'pending'`);
  await addColumnIfMissing('availability', 'schedule_id INTEGER');
  await addColumnIfMissing('schedules', 'shift_type TEXT');
  // Lets an admin assign a shift to an employee who marked themselves off —
  // the shift sits in this column as 'pending' until the employee approves
  // or rejects it themselves.
  await addColumnIfMissing('schedules', 'employee_approval TEXT');

  await applyNewHours();

  // Add any missing positions. Retired ones stay in the table so employees
  // who still have them keep their role.
  const existing = new Set((await db.query(`SELECT name FROM roles`)).map((r) => r.name));
  for (const name of POSITIONS) {
    if (existing.has(name)) continue;
    try {
      await db.run(`INSERT INTO roles (name) VALUES ($1)`, [name]);
    } catch (_) {
      // Another instance starting at the same time added it first.
    }
  }
}

module.exports = { migrate };
