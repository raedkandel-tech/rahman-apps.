import { all, get, run, tx, openDb } from "./sqlite";
import { dbKey } from "./space";
export { all, get, run, tx };

export const SCHEMA = `
CREATE TABLE IF NOT EXISTS app_settings (key TEXT PRIMARY KEY, value TEXT);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT
);

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'staff',           -- admin | accountant | staff | teacher
  teacher_id INTEGER REFERENCES teachers(id) ON DELETE SET NULL,
  active INTEGER NOT NULL DEFAULT 1,
  last_login TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS programs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,
  description TEXT,
  active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS plans (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  sessions_per_week INTEGER NOT NULL,
  monthly_fee REAL NOT NULL,
  active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS teachers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  gender TEXT NOT NULL DEFAULT 'male',          -- male | female
  phone TEXT,
  country TEXT,
  specialty TEXT,
  ijazah TEXT,
  pay_type TEXT NOT NULL DEFAULT 'per_session', -- per_session | monthly
  pay_rate REAL NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active',        -- active | inactive
  join_date TEXT,
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS students (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  gender TEXT NOT NULL DEFAULT 'male',
  phone TEXT,
  guardian_name TEXT,
  country TEXT,
  birth_year INTEGER,
  program_id INTEGER REFERENCES programs(id) ON DELETE SET NULL,
  plan_id INTEGER REFERENCES plans(id) ON DELETE SET NULL,
  teacher_id INTEGER REFERENCES teachers(id) ON DELETE SET NULL,
  monthly_fee REAL NOT NULL DEFAULT 0,
  discount REAL NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active',        -- active | paused | trial | left
  join_date TEXT,
  progress TEXT,
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- circles (حلقات): one level/program can have several circles, each with one or more teachers
CREATE TABLE IF NOT EXISTS circles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  program_id INTEGER REFERENCES programs(id) ON DELETE SET NULL,
  level TEXT,
  gender TEXT NOT NULL DEFAULT 'mixed',         -- male | female | mixed
  days TEXT,
  time TEXT,
  capacity INTEGER,
  status TEXT NOT NULL DEFAULT 'active',        -- active | inactive
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS circle_teachers (
  circle_id INTEGER NOT NULL REFERENCES circles(id) ON DELETE CASCADE,
  teacher_id INTEGER NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
  PRIMARY KEY (circle_id, teacher_id)
);

CREATE TABLE IF NOT EXISTS invoices (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  number TEXT NOT NULL UNIQUE,
  student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  period TEXT NOT NULL,                         -- YYYY-MM
  description TEXT,
  amount REAL NOT NULL,
  discount REAL NOT NULL DEFAULT 0,
  issue_date TEXT NOT NULL,
  due_date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'unpaid',        -- unpaid | partial | paid | cancelled
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_invoices_student ON invoices(student_id);
CREATE INDEX IF NOT EXISTS idx_invoices_period ON invoices(period);

CREATE TABLE IF NOT EXISTS payments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  receipt_no TEXT NOT NULL UNIQUE,
  invoice_id INTEGER REFERENCES invoices(id) ON DELETE SET NULL,
  student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  amount REAL NOT NULL,
  method TEXT NOT NULL,
  reference TEXT,
  date TEXT NOT NULL,
  notes TEXT,
  created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_payments_date ON payments(date);

CREATE TABLE IF NOT EXISTS expenses (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  category TEXT NOT NULL,
  description TEXT,
  amount REAL NOT NULL,
  method TEXT,
  date TEXT NOT NULL,
  teacher_id INTEGER REFERENCES teachers(id) ON DELETE SET NULL,
  period TEXT,                                  -- for salaries: YYYY-MM
  created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_expenses_date ON expenses(date);

CREATE TABLE IF NOT EXISTS session_reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  teacher_id INTEGER REFERENCES teachers(id) ON DELETE SET NULL,
  date TEXT NOT NULL,
  attendance TEXT NOT NULL DEFAULT 'present',   -- present | absent | excused | teacher_absent
  lesson TEXT,
  memorization TEXT,
  revision TEXT,
  rating TEXT,
  homework TEXT,
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_reports_date ON session_reports(date);

CREATE TABLE IF NOT EXISTS exams (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  part TEXT,
  examiner TEXT,
  date TEXT NOT NULL,
  time TEXT,
  status TEXT NOT NULL DEFAULT 'scheduled',     -- scheduled | passed | failed | postponed
  score REAL,
  grade TEXT,
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS certificates (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  number TEXT NOT NULL UNIQUE,
  student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  grade TEXT,
  signer TEXT,
  issue_date TEXT NOT NULL,
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS activity_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
`;

const DEFAULT_SETTINGS: Record<string, string> = {
  academy_name: "أكاديمية الرحمن القرآنية أونلاين",
  academy_slogan: "تعليم القرآن الكريم عن بُعد",
  director: "الشيخ رائد قنديل",
  phone: "",
  email: "",
  whatsapp_group: "",
  currency: "USD",
  currency_symbol: "$",
  invoice_prefix: "INV",
  receipt_prefix: "RCT",
  certificate_prefix: "CER",
  invoice_due_days: "7",
  invoice_footer: "جزاكم الله خيراً على ثقتكم بأكاديمية الرحمن القرآنية.",
  wa_reminder:
    "السلام عليكم ورحمة الله، نذكّركم بلطف بسداد رسوم {الشهر} للطالب/ة {الطالب} بقيمة {المبلغ}. بارك الله فيكم.",
};

const DEFAULT_PROGRAMS = [
  "الحفظ الغيبي",
  "ضبط وإتقان",
  "القراءات العشر",
  "الإجازة بالسند",
  "القراءة العربية السليمة",
];

const DEFAULT_PLANS: [string, number, number][] = [
  ["مرتان أسبوعياً", 2, 30],
  ["3 مرات أسبوعياً", 3, 40],
  ["4 مرات أسبوعياً", 4, 50],
];

/** First run (and after restoring an old backup): default settings, programs and plans. */
function seed() {
  // students.circle_id (added with the circles feature; old databases and backups get it here)
  if (!all<{ name: string }>("PRAGMA table_info(students)").some((c) => c.name === "circle_id")) {
    run("ALTER TABLE students ADD COLUMN circle_id INTEGER REFERENCES circles(id) ON DELETE SET NULL");
  }
  run("CREATE INDEX IF NOT EXISTS idx_students_circle ON students(circle_id)");
  migrate();
  for (const [k, v] of Object.entries(DEFAULT_SETTINGS)) run("INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)", k, v);
  if (get<{ c: number }>("SELECT COUNT(*) AS c FROM programs")!.c === 0) for (const n of DEFAULT_PROGRAMS) run("INSERT INTO programs (name) VALUES (?)", n);
  if (get<{ c: number }>("SELECT COUNT(*) AS c FROM plans")!.c === 0) for (const [n, w, fee] of DEFAULT_PLANS) run("INSERT INTO plans (name, sessions_per_week, monthly_fee) VALUES (?, ?, ?)", n, w, fee);
}
/** Columns added after the first version (old databases, backups and the computer version get them here). */
const ADDED: [string, string, string][] = [
  // currencies: US dollar or Syrian pound, kept with every amount
  ["students", "currency", "TEXT NOT NULL DEFAULT 'USD'"],
  ["teachers", "pay_currency", "TEXT NOT NULL DEFAULT 'USD'"],
  ["invoices", "currency", "TEXT NOT NULL DEFAULT 'USD'"],
  ["payments", "currency", "TEXT NOT NULL DEFAULT 'USD'"],
  ["expenses", "currency", "TEXT NOT NULL DEFAULT 'USD'"],
  // time zone of the student (to tell them the circle time at their place)
  ["students", "timezone", "TEXT"],
  // structured lesson: sura + ayat, so progress can be counted
  ["session_reports", "uid", "TEXT"],
  ["session_reports", "mem_sura", "INTEGER"],
  ["session_reports", "mem_from", "INTEGER"],
  ["session_reports", "mem_to", "INTEGER"],
  ["session_reports", "rev_sura", "INTEGER"],
  ["session_reports", "rev_from", "INTEGER"],
  ["session_reports", "rev_to", "INTEGER"],
  ["session_reports", "mem_ayat", "INTEGER"],
  ["session_reports", "rev_ayat", "INTEGER"],
  ["exams", "uid", "TEXT"],
  // school account (Rafiq) linked to the student / teacher record
  ["students", "cloud_id", "TEXT"],
  ["teachers", "cloud_id", "TEXT"],
  // what exactly changed (record, before → after)
  ["activity_log", "entity", "TEXT"],
  ["activity_log", "entity_id", "INTEGER"],
  ["activity_log", "details", "TEXT"],
];
function migrate() {
  const cols = new Map<string, Set<string>>();
  for (const [t, c, def] of ADDED) {
    if (!cols.has(t)) cols.set(t, new Set(all<{ name: string }>(`PRAGMA table_info(${t})`).map((x) => x.name)));
    if (!cols.get(t)!.has(c)) {
      run(`ALTER TABLE ${t} ADD COLUMN ${c} ${def}`);
      cols.get(t)!.add(c);
    }
  }
  run("CREATE INDEX IF NOT EXISTS idx_reports_student ON session_reports(student_id, date)");
  run("CREATE INDEX IF NOT EXISTS idx_reports_uid ON session_reports(uid)");
  // shares: a teacher's own copy (only his circles) and parents' links; the code never leaves the managers' devices
  run(`CREATE TABLE IF NOT EXISTS shares (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    kind TEXT NOT NULL,                 -- teacher | parent
    ref_id INTEGER NOT NULL,            -- teacher id or student id
    code TEXT NOT NULL UNIQUE,
    up_since INTEGER NOT NULL DEFAULT 0, -- teacher reports already taken in
    active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`);
  run("INSERT OR IGNORE INTO settings (key, value) VALUES ('timezone', 'Asia/Damascus')");
}

export const DB_NAME = "academy";
// each center has its own database on the device (see lib/space.ts)
export const openAppDb = () => openDb(dbKey(), SCHEMA, seed);
type Param = string | number | null;

export function getSettings(): Record<string, string> {
  const rows = all<{ key: string; value: string }>("SELECT key, value FROM settings");
  const s: Record<string, string> = { ...DEFAULT_SETTINGS };
  for (const r of rows) s[r.key] = r.value ?? "";
  return s;
}

export function setSetting(key: string, value: string) {
  run("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", key, value);
}

/** Next sequential document number, e.g. INV-2026-0001 */
export function nextNumber(table: "invoices" | "payments" | "certificates", prefixKey: string): string {
  const col = table === "payments" ? "receipt_no" : "number";
  const prefix = getSettings()[prefixKey] || "DOC";
  const year = new Date().getFullYear();
  const base = `${prefix}-${year}-`;
  const row = get<{ n: string }>(
    `SELECT ${col} AS n FROM ${table} WHERE ${col} LIKE ? ORDER BY ${col} DESC LIMIT 1`,
    base + "%",
  );
  const last = row ? parseInt(row.n.slice(base.length), 10) || 0 : 0;
  return base + String(last + 1).padStart(4, "0");
}

/** entity/id say which record; details say what changed (e.g. "المبلغ: 30 ← 25") */
export function logActivity(userId: number | null, action: string, entity?: string, entityId?: number | null, details?: string | null) {
  run("INSERT INTO activity_log (user_id, action, entity, entity_id, details) VALUES (?, ?, ?, ?, ?)", userId, action, entity ?? null, entityId ?? null, details ?? null);
}

/** "الاسم: أحمد ← محمد · المبلغ: 30 ← 25" for the fields that changed */
export function diffText(before: Record<string, unknown> | undefined, after: Record<string, unknown>, labels: Record<string, string>): string | null {
  if (!before) return null;
  const out: string[] = [];
  for (const [k, label] of Object.entries(labels)) {
    if (!(k in after)) continue;
    const a = before[k] ?? "", b = after[k] ?? "";
    if (String(a) !== String(b)) out.push(`${label}: ${a === "" ? "—" : a} ← ${b === "" ? "—" : b}`);
  }
  return out.length ? out.join(" · ") : null;
}
