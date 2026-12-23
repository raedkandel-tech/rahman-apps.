// Excel sheets of the academy app: one entry per section, in the order they are imported
// (programs and teachers before circles, circles before students, students before invoices...).
import { all, get, getSettings, nextNumber, run } from "./db";
import { can, currentUser } from "./auth";
import { refreshInvoiceStatus } from "./finance";
import { addDays, ATTENDANCE, CIRCLE_GENDER, CIRCLE_STATUS, EXAM_STATUS, EXPENSE_CATEGORIES, INVOICE_STATUS, LEVELS, PAYMENT_METHODS, RATINGS, STUDENT_STATUS, today } from "./utils";
import { SURAS, rangeAyat, suraName } from "./suras";
import { names, norm, nz, refId, RowError, upsert, type Col, type Entity } from "./sheets";

export const APP_NAME = "أكاديمية الرحمن";
export const FILE_BASE = "أكاديمية-الرحمن";

export function allowed(e: Entity, mode: "import" | "export") {
  const perm = mode === "export" ? e.exportPerm ?? e.perm : e.perm;
  return !perm || can(currentUser(), perm);
}

const label = (m: Record<string, { label: string }>) => Object.fromEntries(Object.entries(m).map(([k, v]) => [k, v.label]));
const GENDER = { male: "ذكر", female: "أنثى" };
const CURRENCY: Col = { key: "currency", label: "العملة", kind: "enum", options: { USD: "دولار", SYP: "ليرة سورية" }, hint: "دولار أو ليرة سورية" };
const strip = (n: string) => n.replace(/^(الأستاذة?|المعلمة|المعلم|الشيخة?)\s+/, "").trim();

/* ---- references by name ---- */
const programId = (n: unknown) => refId("SELECT id FROM programs WHERE name = ?", n, "البرنامج", (x) => run("INSERT INTO programs (name) VALUES (?)", x).lastInsertRowid);
const planId = (n: unknown) => refId("SELECT id FROM plans WHERE name = ?", n, "الباقة");
const teacherId = (n: unknown, create = false) =>
  refId("SELECT id FROM teachers WHERE name = ?", strip(norm(n)), "المعلم", create ? (x) => run("INSERT INTO teachers (name) VALUES (?)", x).lastInsertRowid : undefined);
const circleId = (n: unknown, program: number | null | undefined) =>
  refId("SELECT id FROM circles WHERE name = ?", n, "الحلقة", (x) => run("INSERT INTO circles (name, program_id) VALUES (?, ?)", x, program ?? null).lastInsertRowid);
/** Student by number (filled on export) when it matches the name, otherwise by name. */
const studentId = (v: Record<string, unknown>) => {
  if (v.student_no) {
    const s = get<{ id: number; name: string }>("SELECT id, name FROM students WHERE id = ?", v.student_no as number);
    if (s && (!v.student || norm(s.name) === norm(v.student))) return s.id;
  }
  if (!norm(v.student)) throw new RowError("«الطالب» مطلوب");
  const n = norm(v.student);
  const hits = all<{ id: number }>("SELECT id FROM students WHERE name = ?", n);
  if (hits.length > 1) throw new RowError(`يوجد ${hits.length} طلاب باسم «${n}». اكتب «رقم الطالب» (من ورقة الطلاب) ليُعرف المقصود`);
  if (!hits[0] && v.student_no && get("SELECT 1 FROM students WHERE id = ?", v.student_no as number)) return v.student_no as number; // renamed in this same file
  if (!hits[0]) throw new RowError(`الطالب «${n}» غير موجود في البرنامج. أضفه أولاً في ورقة الطلاب أو صحّح الاسم`);
  return hits[0].id;
};
const STUDENT_NO: Col = { key: "student_no", label: "رقم الطالب", kind: "int", hint: "اختياري: رقم السجل من ورقة الطلاب، يلزم فقط إن تشابه اسم طالبين", width: 10 };

const students: Col[] = [
  { key: "name", label: "اسم الطالب", required: true, width: 24 },
  { key: "gender", label: "الجنس", kind: "enum", options: GENDER },
  { key: "phone", label: "رقم واتساب", hint: "مع رمز الدولة، مثال: +963912345678", width: 16 },
  { key: "guardian_name", label: "ولي الأمر" },
  { key: "country", label: "الدولة" },
  { key: "birth_year", label: "سنة الميلاد", kind: "int" },
  { key: "program", label: "البرنامج", hint: "اسم من ورقة «البرامج». إن لم يكن موجوداً يُضاف" },
  { key: "circle", label: "الحلقة", hint: "اسم الحلقة. إن لم تكن موجودة تُضاف", width: 18 },
  { key: "teacher", label: "المعلم", hint: "اسم المعلم. إن لم يكن موجوداً يُضاف", width: 18 },
  { key: "plan", label: "الباقة", hint: "اسم من ورقة «الباقات»" },
  { key: "monthly_fee", label: "الرسوم الشهرية", kind: "number", hint: "إن تُركت فارغة تُؤخذ من الباقة" },
  { key: "discount", label: "الخصم الشهري", kind: "number" },
  { ...CURRENCY, hint: "عملة الرسوم: دولار أو ليرة سورية (الافتراضي دولار)" },
  { key: "status", label: "الحالة", kind: "enum", options: label(STUDENT_STATUS) },
  { key: "join_date", label: "تاريخ الالتحاق", kind: "date" },
  { key: "progress", label: "التقدم الحالي", width: 20 },
  { key: "notes", label: "ملاحظات", width: 24 },
];

export const ENTITIES: Entity[] = [
  {
    id: "programs", sheet: "البرامج", title: "البرامج", perm: "settings",
    cols: [
      { key: "name", label: "اسم البرنامج", required: true, width: 24 },
      { key: "description", label: "الوصف", width: 30 },
      { key: "active", label: "فعّال", kind: "bool" },
    ],
    rows: () => all("SELECT * FROM programs ORDER BY id"),
    save: (v) => upsert("programs", v, { name: v.name, description: v.description, active: nz(v.active, 1) },
      () => get<{ id: number }>("SELECT id FROM programs WHERE name = ?", v.name)?.id).res,
  },
  {
    id: "plans", sheet: "الباقات", title: "الباقات", perm: "settings",
    cols: [
      { key: "name", label: "اسم الباقة", required: true, width: 22 },
      { key: "sessions_per_week", label: "عدد الحصص أسبوعياً", kind: "int", required: true },
      { key: "monthly_fee", label: "الرسوم الشهرية", kind: "number" },
      { key: "active", label: "فعّالة", kind: "bool" },
    ],
    rows: () => all("SELECT * FROM plans ORDER BY sessions_per_week"),
    save: (v) => upsert("plans", v, { name: v.name, sessions_per_week: v.sessions_per_week, monthly_fee: nz(v.monthly_fee, 0), active: nz(v.active, 1) },
      () => get<{ id: number }>("SELECT id FROM plans WHERE name = ?", v.name)?.id).res,
  },
  {
    id: "teachers", sheet: "المعلمون", title: "المعلمون", perm: "teachers_edit", exportPerm: "teachers",
    cols: [
      { key: "name", label: "اسم المعلم", required: true, width: 24 },
      { key: "gender", label: "الجنس", kind: "enum", options: GENDER },
      { key: "phone", label: "رقم واتساب", width: 16 },
      { key: "country", label: "الدولة" },
      { key: "specialty", label: "التخصص" },
      { key: "ijazah", label: "الإجازة / السند", width: 20 },
      { key: "pay_type", label: "نظام الأجر", kind: "enum", options: { per_session: "عن كل حصة", monthly: "راتب شهري" } },
      { key: "pay_rate", label: "قيمة الأجر", kind: "number" },
      { key: "status", label: "الحالة", kind: "enum", options: { active: "على رأس العمل", inactive: "متوقف" } },
      { key: "join_date", label: "تاريخ الانضمام", kind: "date" },
      { key: "notes", label: "ملاحظات", width: 24 },
      { key: "circles", label: "حلقاته", readOnly: true, width: 24 },
    ],
    rows: () => all(`SELECT t.*, (SELECT group_concat(c.name, '، ') FROM circle_teachers ct JOIN circles c ON c.id = ct.circle_id WHERE ct.teacher_id = t.id) AS circles FROM teachers t ORDER BY t.name`),
    save: (v) => {
      const name = strip(v.name);
      return upsert("teachers", v, {
        name, gender: nz(v.gender, "male"), phone: v.phone, country: v.country, specialty: v.specialty, ijazah: v.ijazah,
        pay_type: nz(v.pay_type, "per_session"), pay_rate: nz(v.pay_rate, 0), status: nz(v.status, "active"), join_date: v.join_date, notes: v.notes,
      }, () => get<{ id: number }>("SELECT id FROM teachers WHERE name = ?", name)?.id).res;
    },
    lists: () => ({ "المعلمون": all<{ name: string }>("SELECT name FROM teachers WHERE status = 'active' ORDER BY name").map((r) => r.name) }),
  },
  {
    id: "circles", sheet: "الحلقات", title: "الحلقات", perm: "circles_edit",
    note: "يمكن إضافة عدة حلقات للبرنامج والمستوى نفسه، ولكل حلقة معلم أو أكثر.",
    cols: [
      { key: "name", label: "اسم الحلقة", required: true, width: 22 },
      { key: "program", label: "البرنامج", hint: "إن لم يكن موجوداً يُضاف", width: 18 },
      { key: "level", label: "المستوى", hint: `مثال: ${LEVELS.join("، ")}` },
      { key: "teachers", label: "المعلمون", hint: "اسم معلم أو أكثر، بينها فاصلة (،). المعلم غير الموجود يُضاف", width: 30 },
      { key: "gender", label: "الفئة", kind: "enum", options: CIRCLE_GENDER },
      { key: "days", label: "الأيام", width: 20 },
      { key: "time", label: "الوقت" },
      { key: "capacity", label: "السعة", kind: "int" },
      { key: "status", label: "الحالة", kind: "enum", options: label(CIRCLE_STATUS) },
      { key: "notes", label: "ملاحظات", width: 24 },
      { key: "students", label: "عدد الطلاب", readOnly: true },
    ],
    rows: () => all(`SELECT c.*, p.name AS program,
        (SELECT group_concat(t.name, '، ') FROM circle_teachers ct JOIN teachers t ON t.id = ct.teacher_id WHERE ct.circle_id = c.id) AS teachers,
        (SELECT COUNT(*) FROM students s WHERE s.circle_id = c.id AND s.status IN ('active','trial')) AS students
      FROM circles c LEFT JOIN programs p ON p.id = c.program_id ORDER BY p.name, c.level, c.name`),
    save: (v) => {
      const program = v.program === undefined ? undefined : programId(v.program);
      const r = upsert("circles", v, {
        name: v.name, program_id: program, level: v.level, gender: nz(v.gender, "mixed"), days: v.days, time: v.time,
        capacity: v.capacity, status: nz(v.status, "active"), notes: v.notes,
      }, () => get<{ id: number }>("SELECT id FROM circles WHERE name = ?", v.name)?.id);
      if (v.teachers !== undefined) {
        const want = names(v.teachers).map((n) => teacherId(n, true)!);
        const have = all<{ teacher_id: number }>("SELECT teacher_id FROM circle_teachers WHERE circle_id = ?", r.id).map((x) => x.teacher_id);
        const differs = want.length !== have.length || want.some((t) => !have.includes(t));
        if (differs) {
          run("DELETE FROM circle_teachers WHERE circle_id = ?", r.id);
          for (const t of want) run("INSERT OR IGNORE INTO circle_teachers (circle_id, teacher_id) VALUES (?, ?)", r.id, t);
          if (r.res === "skipped") return "updated";
        }
      }
      return r.res;
    },
    lists: () => ({ "الحلقات": all<{ name: string }>("SELECT name FROM circles WHERE status = 'active' ORDER BY name").map((r) => r.name) }),
  },
  {
    id: "students", sheet: "الطلاب", title: "الطلاب", perm: "students_edit",
    note: "الطالب الذي له الاسم ورقم الهاتف نفسهما يُحدَّث ولا يُكرَّر.",
    cols: students,
    rows: () => all(`SELECT s.*, p.name AS program, c.name AS circle, t.name AS teacher, pl.name AS plan FROM students s
      LEFT JOIN programs p ON p.id = s.program_id LEFT JOIN circles c ON c.id = s.circle_id LEFT JOIN teachers t ON t.id = s.teacher_id
      LEFT JOIN plans pl ON pl.id = s.plan_id ORDER BY s.name`),
    save: (v) => {
      const program = v.program === undefined ? undefined : programId(v.program);
      const plan = v.plan === undefined ? undefined : planId(v.plan);
      let fee = v.monthly_fee;
      if (fee === null) fee = plan ? get<{ f: number }>("SELECT monthly_fee AS f FROM plans WHERE id = ?", plan)?.f ?? 0 : 0;
      return upsert("students", v, {
        name: v.name, gender: nz(v.gender, "male"), phone: v.phone, guardian_name: v.guardian_name, country: v.country, birth_year: v.birth_year,
        program_id: program, plan_id: plan,
        circle_id: v.circle === undefined ? undefined : circleId(v.circle, program),
        teacher_id: v.teacher === undefined ? undefined : teacherId(v.teacher, true),
        monthly_fee: fee, discount: nz(v.discount, 0), currency: nz(v.currency, "USD"), status: nz(v.status, "active"), join_date: v.join_date === null ? today() : v.join_date,
        progress: v.progress, notes: v.notes,
      }, () => v.phone ? get<{ id: number }>("SELECT id FROM students WHERE name = ? AND phone = ?", v.name, v.phone)?.id : undefined).res;
    },
    lists: () => ({
      "البرامج": all<{ name: string }>("SELECT name FROM programs WHERE active = 1 ORDER BY id").map((r) => r.name),
      "الباقات": all<{ name: string }>("SELECT name FROM plans WHERE active = 1 ORDER BY sessions_per_week").map((r) => r.name),
      "حالة الطالب": Object.values(label(STUDENT_STATUS)),
    }),
  },
  {
    id: "invoices", sheet: "الفواتير", title: "الفواتير", perm: "finance",
    note: "رقم الفاتورة يُولَّد تلقائياً إن تُرك فارغاً. حالة الدفع تُحسب من المقبوضات (إلا «ملغاة»).",
    cols: [
      { key: "number", label: "رقم الفاتورة", width: 16 },
      { key: "student", label: "الطالب", required: true, width: 22 }, STUDENT_NO,
      { key: "period", label: "الشهر", kind: "month", required: true },
      { key: "description", label: "البيان", width: 22 },
      { key: "amount", label: "المبلغ", kind: "number", required: true },
      { key: "discount", label: "الخصم", kind: "number" },
      { ...CURRENCY, hint: "إن تُركت فارغة تُؤخذ عملة الطالب" },
      { key: "issue_date", label: "تاريخ الإصدار", kind: "date" },
      { key: "due_date", label: "تاريخ الاستحقاق", kind: "date" },
      { key: "status", label: "الحالة", kind: "enum", options: label(INVOICE_STATUS), hint: "اكتب «ملغاة» لإلغاء الفاتورة، وغيرها يُحسب تلقائياً" },
      { key: "notes", label: "ملاحظات", width: 22 },
      { key: "paid", label: "المدفوع", readOnly: true },
      { key: "balance", label: "المتبقي", readOnly: true },
    ],
    rows: () => all(`SELECT i.*, s.name AS student, s.id AS student_no, COALESCE((SELECT SUM(p.amount) FROM payments p WHERE p.invoice_id = i.id),0) AS paid,
        CASE WHEN i.status = 'cancelled' THEN 0 ELSE (i.amount - i.discount) - COALESCE((SELECT SUM(p.amount) FROM payments p WHERE p.invoice_id = i.id),0) END AS balance
      FROM invoices i JOIN students s ON s.id = i.student_id ORDER BY i.issue_date DESC, i.id DESC`),
    save: (v) => {
      type Ex = { id: number; status: string };
      const existing = v.id ? get<Ex>("SELECT id, status FROM invoices WHERE id = ?", v.id) : v.number ? get<Ex>("SELECT id, status FROM invoices WHERE number = ?", v.number) : undefined;
      // only "cancelled" is taken from the file; paid / partial / unpaid follow the payments
      const status = v.status === "cancelled" ? "cancelled" : !existing ? "unpaid" : existing.status === "cancelled" && v.status ? "unpaid" : undefined;
      const issue = v.issue_date ?? (existing ? undefined : today());
      const r = upsert("invoices", v, {
        number: v.number ?? (existing ? undefined : nextNumber("invoices", "invoice_prefix")),
        student_id: studentId(v), period: v.period, description: v.description, amount: v.amount, discount: nz(v.discount, 0),
        currency: v.currency ?? (existing ? undefined : get<{ c: string }>("SELECT currency AS c FROM students WHERE id = ?", studentId(v))?.c ?? "USD"),
        issue_date: issue,
        due_date: v.due_date ?? (existing ? undefined : addDays(issue!, parseInt(getSettings().invoice_due_days || "7", 10))),
        status, notes: v.notes,
      }, () => existing?.id);
      refreshInvoiceStatus(r.id);
      return r.res;
    },
    lists: () => ({ "الطلاب": all<{ name: string }>("SELECT name FROM students WHERE status <> 'left' ORDER BY name").map((r) => r.name) }),
  },
  {
    id: "payments", sheet: "المقبوضات", title: "المقبوضات", perm: "finance",
    note: "رقم الإيصال يُولَّد تلقائياً إن تُرك فارغاً. اكتب رقم الفاتورة لربط الدفعة بها.",
    cols: [
      { key: "receipt_no", label: "رقم الإيصال", width: 16 },
      { key: "student", label: "الطالب", required: true, width: 22 }, STUDENT_NO,
      { key: "invoice", label: "رقم الفاتورة", width: 16 },
      { key: "amount", label: "المبلغ", kind: "number", required: true },
      { ...CURRENCY, hint: "إن تُركت فارغة: عملة الفاتورة أو الطالب" },
      { key: "method", label: "طريقة الدفع", hint: PAYMENT_METHODS.join("، ") },
      { key: "reference", label: "رقم الحوالة / المرجع" },
      { key: "date", label: "التاريخ", kind: "date" },
      { key: "notes", label: "ملاحظات", width: 22 },
    ],
    rows: () => all(`SELECT p.*, s.name AS student, s.id AS student_no, i.number AS invoice FROM payments p JOIN students s ON s.id = p.student_id
      LEFT JOIN invoices i ON i.id = p.invoice_id ORDER BY p.date DESC, p.id DESC`),
    save: (v) => {
      const sid = studentId(v);
      let inv: number | null | undefined = undefined;
      if (v.invoice !== undefined) {
        inv = null;
        if (v.invoice) {
          const i = get<{ id: number; student_id: number }>("SELECT id, student_id FROM invoices WHERE number = ?", norm(v.invoice));
          if (!i) throw new RowError(`الفاتورة «${norm(v.invoice)}» غير موجودة`);
          if (i.student_id !== sid) throw new RowError(`الفاتورة «${norm(v.invoice)}» ليست لهذا الطالب`);
          inv = i.id;
        }
      }
      const existing = v.id ? get<{ id: number; invoice_id: number | null }>("SELECT id, invoice_id FROM payments WHERE id = ?", v.id)
        : v.receipt_no ? get<{ id: number; invoice_id: number | null }>("SELECT id, invoice_id FROM payments WHERE receipt_no = ?", v.receipt_no) : undefined;
      if (v.amount <= 0) throw new RowError("المبلغ يجب أن يكون أكبر من صفر");
      const r = upsert("payments", v, {
        receipt_no: v.receipt_no ?? (existing ? undefined : nextNumber("payments", "receipt_prefix")),
        student_id: sid, invoice_id: inv, amount: v.amount,
        currency: v.currency ?? (existing ? undefined : (inv ? get<{ c: string }>("SELECT currency AS c FROM invoices WHERE id = ?", inv)?.c : undefined) ?? get<{ c: string }>("SELECT currency AS c FROM students WHERE id = ?", sid)?.c ?? "USD"),
        method: nz(v.method, PAYMENT_METHODS[0]), reference: v.reference,
        date: v.date ?? (existing ? undefined : today()), notes: v.notes,
        created_by: existing ? undefined : currentUser()?.id ?? null,
      }, () => existing?.id);
      if (existing?.invoice_id) refreshInvoiceStatus(existing.invoice_id);
      const now = get<{ invoice_id: number | null }>("SELECT invoice_id FROM payments WHERE id = ?", r.id)?.invoice_id;
      if (now) refreshInvoiceStatus(now);
      return r.res;
    },
    lists: () => ({ "طرق الدفع": PAYMENT_METHODS }),
  },
  {
    id: "expenses", sheet: "المصروفات", title: "المصروفات", perm: "finance",
    cols: [
      { key: "date", label: "التاريخ", kind: "date", required: true },
      { key: "category", label: "البند", required: true, hint: EXPENSE_CATEGORIES.join("، "), width: 22 },
      { key: "description", label: "البيان", width: 24 },
      { key: "amount", label: "المبلغ", kind: "number", required: true },
      { ...CURRENCY, hint: "دولار أو ليرة سورية (الافتراضي دولار)" },
      { key: "method", label: "طريقة الدفع" },
      { key: "teacher", label: "المعلم", hint: "لرواتب المعلمين فقط" },
      { key: "period", label: "عن شهر", kind: "month", hint: "لرواتب المعلمين" },
    ],
    rows: () => all("SELECT e.*, t.name AS teacher FROM expenses e LEFT JOIN teachers t ON t.id = e.teacher_id ORDER BY e.date DESC, e.id DESC"),
    save: (v) => upsert("expenses", v, {
      date: v.date, category: v.category, description: v.description, amount: v.amount, currency: nz(v.currency, "USD"), method: v.method,
      teacher_id: v.teacher === undefined ? undefined : teacherId(v.teacher), period: v.period,
      created_by: v.id ? undefined : currentUser()?.id ?? null,
    }).res,
    lists: () => ({ "بنود المصروفات": EXPENSE_CATEGORIES }),
  },
  {
    id: "reports", sheet: "تقارير الحصص", title: "تقارير الحصص", perm: "students_edit", exportPerm: "students_edit",
    cols: [
      { key: "date", label: "التاريخ", kind: "date", required: true },
      { key: "student", label: "الطالب", required: true, width: 22 }, STUDENT_NO,
      { key: "teacher", label: "المعلم", hint: "إن تُرك فارغاً يُؤخذ معلم الطالب", width: 18 },
      { key: "attendance", label: "الحضور", kind: "enum", options: label(ATTENDANCE) },
      { key: "lesson", label: "الدرس", width: 20 },
      { key: "mem_sura", label: "سورة الحفظ", hint: "اسم السورة أو رقمها (1–114)", width: 14 },
      { key: "mem_from", label: "الحفظ من آية", kind: "int" },
      { key: "mem_to", label: "الحفظ إلى آية", kind: "int" },
      { key: "rev_sura", label: "سورة المراجعة", hint: "اسم السورة أو رقمها", width: 14 },
      { key: "rev_from", label: "المراجعة من آية", kind: "int" },
      { key: "rev_to", label: "المراجعة إلى آية", kind: "int" },
      { key: "memorization", label: "ملاحظة الحفظ", width: 20 },
      { key: "revision", label: "ملاحظة المراجعة", width: 20 },
      { key: "rating", label: "التقييم", hint: RATINGS.join("، ") },
      { key: "homework", label: "الواجب", width: 20 },
      { key: "notes", label: "ملاحظات", width: 22 },
    ],
    rows: () => all<Record<string, unknown>>(`SELECT r.*, s.name AS student, s.id AS student_no, t.name AS teacher FROM session_reports r JOIN students s ON s.id = r.student_id
      LEFT JOIN teachers t ON t.id = r.teacher_id ORDER BY r.date DESC, r.id DESC`)
      .map((r) => ({ ...r, mem_sura: suraName(r.mem_sura as number) || null, rev_sura: suraName(r.rev_sura as number) || null })),
    save: (v) => {
      const sid = studentId(v);
      const sura = (x: unknown, what: string): number | null | undefined => {
        if (x === undefined) return undefined;
        if (x === null || norm(x) === "") return null;
        const n = Number(String(x).replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))));
        if (Number.isInteger(n) && n >= 1 && n <= 114) return n;
        const k = norm(x).replace(/^سورة\s+/, "").replace(/[أإآ]/g, "ا").replace(/ة$/, "ه");
        const i = SURAS.findIndex(([name]) => name.replace(/[أإآ]/g, "ا").replace(/ة$/, "ه") === k);
        if (i < 0) throw new RowError(`«${what}»: السورة «${norm(x)}» غير معروفة`);
        return i + 1;
      };
      const ms = sura(v.mem_sura, "سورة الحفظ"), rs = sura(v.rev_sura, "سورة المراجعة");
      const ayat = (s: number | null | undefined, f: unknown, t: unknown) => (s === undefined ? undefined : rangeAyat(s, f as number, t as number) || null);
      const t = v.teacher ? teacherId(v.teacher) : v.teacher === null || !v.id ? get<{ t: number | null }>("SELECT teacher_id AS t FROM students WHERE id = ?", sid)?.t ?? null : undefined;
      return upsert("session_reports", v, {
        date: v.date, student_id: sid, teacher_id: t, attendance: nz(v.attendance, "present"), lesson: v.lesson, memorization: v.memorization,
        revision: v.revision, rating: v.rating, homework: v.homework, notes: v.notes,
        mem_sura: ms, mem_from: v.mem_from, mem_to: v.mem_to, mem_ayat: ayat(ms, v.mem_from, v.mem_to),
        rev_sura: rs, rev_from: v.rev_from, rev_to: v.rev_to, rev_ayat: ayat(rs, v.rev_from, v.rev_to),
        uid: v.id ? undefined : crypto.randomUUID(),
      }).res;
    },
    lists: () => ({ "التقييم": RATINGS }),
  },
  {
    id: "exams", sheet: "اختبارات السبر", title: "اختبارات السبر", perm: "students_edit", exportPerm: "students_edit",
    cols: [
      { key: "student", label: "الطالب", required: true, width: 22 }, STUDENT_NO,
      { key: "title", label: "عنوان الاختبار", required: true, width: 22 },
      { key: "part", label: "الأجزاء / المقرر" },
      { key: "examiner", label: "الممتحن" },
      { key: "date", label: "التاريخ", kind: "date", required: true },
      { key: "time", label: "الوقت" },
      { key: "status", label: "الحالة", kind: "enum", options: label(EXAM_STATUS) },
      { key: "score", label: "الدرجة", kind: "number" },
      { key: "grade", label: "التقدير" },
      { key: "notes", label: "ملاحظات", width: 22 },
    ],
    rows: () => all("SELECT e.*, s.name AS student, s.id AS student_no FROM exams e JOIN students s ON s.id = e.student_id ORDER BY e.date DESC"),
    save: (v) => upsert("exams", v, {
      student_id: studentId(v), title: v.title, part: v.part, examiner: v.examiner, date: v.date, time: v.time,
      status: nz(v.status, "scheduled"), score: v.score, grade: v.grade, notes: v.notes,
    }).res,
  },
];

