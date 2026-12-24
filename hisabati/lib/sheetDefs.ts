// Excel sheets of «حساباتي», in import order: wallets → categories → transactions → debts → goals → bills.
import { all, get, mainCur, run, walletBalances } from "./db";
import { currentUser } from "./auth";
import { CURRENCIES, TX_TYPES, today, WALLET_KINDS } from "./utils";
import { norm, nz, RowError, upsert, type Entity, type Row } from "./sheets";

export const APP_NAME = "حساباتي";
export const FILE_BASE = "حساباتي";

export function allowed(_e: Entity, _mode: "import" | "export") {
  return !!currentUser(); // personal app: one owner can do everything
}

const TYPE_IE = { income: "دخل", expense: "مصروف" };
const TX_LABELS = Object.fromEntries(Object.entries(TX_TYPES).map(([k, v]) => [k, v.label]));
const r2 = (n: number) => Math.round(n * 100) / 100;

function walletId(name: unknown, label = "المحفظة"): number | null {
  const n = norm(name);
  if (!n) return null;
  const w = get<{ id: number }>("SELECT id FROM wallets WHERE name = ?", n);
  if (!w) throw new RowError(`«${label}»: المحفظة «${n}» غير موجودة. أضفها في ورقة «المحافظ» أولاً`);
  return w.id;
}
function categoryId(name: unknown, type: string): number | null {
  const n = norm(name);
  if (!n) return null;
  return get<{ id: number }>("SELECT id FROM categories WHERE name = ? AND type = ?", n, type)?.id
    ?? run("INSERT INTO categories (name, type, icon) VALUES (?, ?, ?)", n, type, type === "income" ? "💰" : "🏷️").lastInsertRowid;
}

export const ENTITIES: Entity[] = [
  {
    id: "wallets", sheet: "المحافظ", title: "المحافظ",
    cols: [
      { key: "name", label: "اسم المحفظة", required: true, width: 20 },
      { key: "kind", label: "النوع", kind: "enum", options: Object.fromEntries(Object.entries(WALLET_KINDS).map(([k, v]) => [k, v.label])) },
      { key: "currency", label: "العملة", kind: "enum", options: Object.fromEntries(Object.entries(CURRENCIES).map(([k, v]) => [k, v.label])), hint: "ليرة سورية / دولار / ليرة تركية" },
      { key: "opening_balance", label: "الرصيد الافتتاحي", kind: "number" },
      { key: "active", label: "فعّالة", kind: "bool" },
      { key: "balance", label: "الرصيد الحالي", readOnly: true },
    ],
    rows: () => walletBalances(),
    save: (v) => upsert("wallets", v, { name: v.name, kind: nz(v.kind, "cash"), currency: v.currency ?? (v.id ? undefined : mainCur()), opening_balance: nz(v.opening_balance, 0), active: nz(v.active, 1) },
      () => get<{ id: number }>("SELECT id FROM wallets WHERE name = ?", v.name)?.id).res,
    lists: () => ({ "المحافظ": all<{ name: string }>("SELECT name FROM wallets WHERE active = 1 ORDER BY sort, id").map((r) => r.name) }),
  },
  {
    id: "categories", sheet: "التصنيفات", title: "التصنيفات والميزانية",
    cols: [
      { key: "name", label: "التصنيف", required: true, width: 20 },
      { key: "type", label: "النوع", kind: "enum", options: TYPE_IE, required: true },
      { key: "icon", label: "رمز", hint: "إيموجي اختياري" },
      { key: "budget", label: "الميزانية الشهرية", kind: "number", hint: "للمصاريف فقط" },
      { key: "active", label: "فعّال", kind: "bool" },
    ],
    rows: () => all("SELECT * FROM categories ORDER BY type DESC, name"),
    save: (v) => upsert("categories", v, { name: v.name, type: v.type, icon: v.icon, budget: v.budget, active: nz(v.active, 1) },
      () => get<{ id: number }>("SELECT id FROM categories WHERE name = ? AND type = ?", v.name, v.type)?.id).res,
    lists: () => ({
      "تصنيفات المصاريف": all<{ name: string }>("SELECT name FROM categories WHERE type = 'expense' AND active = 1 ORDER BY name").map((r) => r.name),
      "تصنيفات الدخل": all<{ name: string }>("SELECT name FROM categories WHERE type = 'income' AND active = 1 ORDER BY name").map((r) => r.name),
    }),
  },
  {
    id: "transactions", sheet: "الحركات", title: "الحركات (دخل ومصروف وتحويل)",
    note: "حركات الديون تُسجَّل من ورقة «الديون». التصنيف غير الموجود يُضاف.",
    cols: [
      { key: "date", label: "التاريخ", kind: "date", required: true },
      { key: "type", label: "النوع", kind: "enum", options: TX_LABELS, required: true, hint: "دخل / مصروف / تحويل" },
      { key: "amount", label: "المبلغ", kind: "number", required: true },
      { key: "wallet", label: "المحفظة", required: true, hint: "للتحويل: المحفظة التي يخرج منها المال", width: 16 },
      { key: "to_wallet", label: "إلى محفظة", hint: "للتحويل فقط", width: 16 },
      { key: "to_amount", label: "المبلغ الواصل", kind: "number", hint: "للتحويل بين عملتين فقط: ما وصل بعملة المحفظة الأخرى" },
      { key: "category", label: "التصنيف", width: 16 },
      { key: "note", label: "ملاحظة", width: 26 },
    ],
    rows: () => all(`SELECT t.id, t.date, t.type, t.amount, t.to_amount, w.name AS wallet, w2.name AS to_wallet, c.name AS category, t.note
      FROM transactions t LEFT JOIN wallets w ON w.id = t.wallet_id LEFT JOIN wallets w2 ON w2.id = t.to_wallet_id LEFT JOIN categories c ON c.id = t.category_id
      ORDER BY t.date DESC, t.id DESC`),
    save: (v) => {
      if (v.type === "debt_in" || v.type === "debt_out") {
        if (v.id && get("SELECT 1 FROM transactions WHERE id = ? AND type = ?", v.id, v.type)) return "skipped";
        throw new RowError("حركات الديون تُسجَّل من ورقة «الديون»");
      }
      if (v.amount <= 0) throw new RowError("المبلغ يجب أن يكون أكبر من صفر");
      const transfer = v.type === "transfer";
      const to = transfer ? walletId(v.to_wallet, "إلى محفظة") : null;
      const from = walletId(v.wallet);
      if (transfer && !to) throw new RowError("التحويل يحتاج «إلى محفظة»");
      if (transfer && to === from) throw new RowError("لا يمكن التحويل إلى المحفظة نفسها");
      const cur = (id: number | null) => get<{ c: string }>("SELECT currency AS c FROM wallets WHERE id = ?", id)?.c;
      const two = transfer && cur(from) !== cur(to);
      if (two && !(v.to_amount > 0)) throw new RowError("التحويل بين عملتين يحتاج «المبلغ الواصل»");
      return upsert("transactions", v, {
        date: v.date, type: v.type, amount: v.amount, to_amount: two ? v.to_amount : null, wallet_id: from, to_wallet_id: to,
        category_id: transfer ? null : v.category === undefined ? undefined : categoryId(v.category, v.type), note: v.note,
      }).res;
    },
  },
  {
    id: "debts", sheet: "الديون", title: "الديون",
    note: "«المبلغ» يُسجَّل عند إضافة الدين الجديد. التسديدات تُسجَّل من صفحة الدين.",
    cols: [
      { key: "person", label: "الشخص", required: true, width: 20 },
      { key: "phone", label: "الهاتف", width: 16 },
      { key: "direction", label: "النوع", kind: "enum", options: { lent: "لي عنده (أقرضته)", borrowed: "علي له (استلفت منه)" }, required: true, width: 20 },
      { key: "amount", label: "المبلغ", kind: "number", hint: "للديون الجديدة فقط" },
      { key: "wallet", label: "المحفظة", hint: "اختياري: من أين خرج المال أو أين دخل" },
      { key: "date", label: "التاريخ", kind: "date" },
      { key: "due_date", label: "موعد السداد", kind: "date" },
      { key: "note", label: "ملاحظة", width: 22 },
      { key: "closed", label: "مُغلق", kind: "bool" },
      { key: "remaining", label: "المتبقي", readOnly: true },
    ],
    rows: () => all<Row>(`SELECT d.*,
        COALESCE((SELECT SUM(amount) FROM transactions t WHERE t.debt_id = d.id AND t.type = CASE d.direction WHEN 'lent' THEN 'debt_out' ELSE 'debt_in' END),0) AS amount,
        COALESCE((SELECT SUM(amount) FROM transactions t WHERE t.debt_id = d.id AND t.type = CASE d.direction WHEN 'lent' THEN 'debt_in' ELSE 'debt_out' END),0) AS paid
      FROM debts d ORDER BY d.closed, d.date DESC`).map((d) => ({ ...d, remaining: d.amount - d.paid })),
    save: (v) => {
      const r = upsert("debts", v, {
        person: v.person, phone: v.phone, direction: v.direction, date: v.date ?? (v.id ? undefined : today()),
        due_date: v.due_date, note: v.note, closed: nz(v.closed, 0),
      });
      if (r.res === "new") {
        if (!(v.amount > 0)) throw new RowError("اكتب «المبلغ» للدين الجديد");
        const d = get<{ date: string }>("SELECT date FROM debts WHERE id = ?", r.id)!;
        const w = walletId(v.wallet);
        run("UPDATE debts SET currency = COALESCE((SELECT currency FROM wallets WHERE id = ?), ?) WHERE id = ?", w, mainCur(), r.id);
        run("INSERT INTO transactions (date, type, amount, wallet_id, debt_id, note) VALUES (?,?,?,?,?,?)",
          d.date, v.direction === "lent" ? "debt_out" : "debt_in", v.amount, w, r.id, v.note ?? null);
      }
      return r.res;
    },
  },
  {
    id: "goals", sheet: "الأهداف", title: "أهداف الادخار",
    note: "تعديل «المدّخر» يُسجَّل كإيداع أو سحب بالفرق.",
    cols: [
      { key: "name", label: "الهدف", required: true, width: 20 },
      { key: "icon", label: "رمز" },
      { key: "target", label: "المبلغ المطلوب", kind: "number", required: true },
      { key: "target_date", label: "التاريخ المستهدف", kind: "date" },
      { key: "saved", label: "المدّخر", kind: "number" },
      { key: "done", label: "تحقق", kind: "bool" },
    ],
    rows: () => all("SELECT g.*, COALESCE((SELECT SUM(amount) FROM goal_moves m WHERE m.goal_id = g.id),0) AS saved FROM goals g ORDER BY g.done, g.id"),
    save: (v) => {
      const r = upsert("goals", v, { name: v.name, icon: v.icon ?? (v.id ? undefined : "🎯"), target: v.target, target_date: v.target_date, done: nz(v.done, 0) },
        () => get<{ id: number }>("SELECT id FROM goals WHERE name = ?", v.name)?.id);
      if (v.saved !== undefined && v.saved !== null) {
        const have = get<{ s: number }>("SELECT COALESCE(SUM(amount),0) AS s FROM goal_moves WHERE goal_id = ?", r.id)!.s;
        const diff = r2(v.saved - have);
        if (Math.abs(diff) > 0.0001) {
          run("INSERT INTO goal_moves (goal_id, date, amount, note) VALUES (?,?,?,?)", r.id, today(), diff, "تعديل من ملف Excel");
          if (r.res === "skipped") return "updated";
        }
      }
      return r.res;
    },
  },
  {
    id: "bills", sheet: "الالتزامات الشهرية", title: "الالتزامات الشهرية",
    cols: [
      { key: "name", label: "الالتزام", required: true, width: 20 },
      { key: "amount", label: "المبلغ", kind: "number", required: true },
      { key: "day", label: "يوم الاستحقاق", kind: "int", hint: "من 1 إلى 28" },
      { key: "type", label: "النوع", kind: "enum", options: TYPE_IE },
      { key: "category", label: "التصنيف" },
      { key: "wallet", label: "المحفظة" },
      { key: "active", label: "فعّال", kind: "bool" },
    ],
    rows: () => all(`SELECT b.*, c.name AS category, w.name AS wallet FROM bills b LEFT JOIN categories c ON c.id = b.category_id
      LEFT JOIN wallets w ON w.id = b.wallet_id ORDER BY b.day`),
    save: (v) => {
      const type = v.type ?? "expense";
      return upsert("bills", v, {
        name: v.name, amount: v.amount, day: v.day === undefined ? undefined : Math.min(28, Math.max(1, v.day ?? 1)), type: v.type === undefined && v.id ? undefined : type,
        category_id: v.category === undefined ? undefined : categoryId(v.category, type), wallet_id: v.wallet === undefined ? undefined : walletId(v.wallet),
        active: nz(v.active, 1),
      }, () => get<{ id: number }>("SELECT id FROM bills WHERE name = ?", v.name)?.id).res;
    },
  },
];
