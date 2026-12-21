import { all, get, run, tx } from "./db";
import { addDays, shiftMonth, thisMonth, today } from "./utils";

export function wipeAll() {
  tx(() => {
    for (const t of ["transactions", "goal_moves", "goals", "debts", "bills"]) run(`DELETE FROM ${t}`);
    run("UPDATE wallets SET opening_balance = 0");
    run("UPDATE categories SET budget = NULL");
  });
}

let seed = 11;
const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const int = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1));
const round = (n: number) => Math.round(n / 1000) * 1000;

export function loadDemo(): string {
  if (get("SELECT 1 FROM transactions LIMIT 1")) return "توجد حركات مسجّلة — امسح البيانات أولاً لتجربة البيانات التجريبية";
  seed = 11;
  const cat = (n: string) => get<{ id: number }>("SELECT id FROM categories WHERE name = ?", n)?.id ?? null;
  const ws = all<{ id: number; kind: string }>("SELECT id, kind FROM wallets ORDER BY sort, id");
  const cash = ws.find((w) => w.kind === "cash")?.id ?? ws[0].id;
  const ew = ws.find((w) => w.kind === "ewallet")?.id ?? cash;
  const save = ws.find((w) => w.kind === "saving")?.id ?? cash;
  const T = (date: string, type: string, amount: number, wallet: number, c: string | null, note: string | null, to: number | null = null, bill: number | null = null) =>
    run("INSERT INTO transactions (date, type, amount, wallet_id, to_wallet_id, category_id, bill_id, note) VALUES (?,?,?,?,?,?,?,?)", date, type, round(amount), wallet, to, c ? cat(c) : null, bill, note);
  tx(() => {
    run("UPDATE wallets SET opening_balance = ? WHERE id = ?", 1500000, cash);
    run("UPDATE wallets SET opening_balance = ? WHERE id = ?", 400000, ew);
    run("UPDATE wallets SET opening_balance = ? WHERE id = ?", 2000000, save);
    const budgets: [string, number][] = [["طعام وخضار", 1800000], ["مواصلات وبنزين", 400000], ["كهرباء وأمبيرات", 350000], ["مطاعم وطلعات", 300000], ["اتصالات وإنترنت", 150000], ["ملابس", 300000]];
    for (const [n, b] of budgets) run("UPDATE categories SET budget = ? WHERE name = ?", b, n);
    const rent = Number(run("INSERT INTO bills (name, amount, day, category_id, wallet_id, type) VALUES ('إيجار البيت', 1200000, 1, ?, ?, 'expense')", cat("إيجار البيت"), cash).lastInsertRowid);
    const net = Number(run("INSERT INTO bills (name, amount, day, category_id, wallet_id, type) VALUES ('اشتراك الإنترنت', 120000, 10, ?, ?, 'expense')", cat("اتصالات وإنترنت"), ew).lastInsertRowid);
    const amp = Number(run("INSERT INTO bills (name, amount, day, category_id, wallet_id, type) VALUES ('اشتراك الأمبيرات', 250000, 5, ?, ?, 'expense')", cat("كهرباء وأمبيرات"), cash).lastInsertRowid);
    const sal = Number(run("INSERT INTO bills (name, amount, day, category_id, wallet_id, type) VALUES ('الراتب', 4500000, 1, ?, ?, 'income')", cat("الراتب"), ew).lastInsertRowid);

    const start = shiftMonth(thisMonth(), -5);
    for (let k = 0; k < 6; k++) {
      const m = shiftMonth(start, k);
      const d = (n: number) => { const x = `${m}-${String(n).padStart(2, "0")}`; return x <= today() ? x : null; };
      const D = (n: number, f: (x: string) => void) => { const x = d(n); if (x) f(x); };
      D(1, (x) => T(x, "income", 4500000, ew, "الراتب", "راتب الشهر", null, sal));
      D(2, (x) => T(x, "transfer", 3600000, ew, null, "سحب من شام كاش", cash));
      D(1, (x) => T(x, "expense", 1200000, cash, "إيجار البيت", null, null, rent));
      D(5, (x) => T(x, "expense", 250000, cash, "كهرباء وأمبيرات", null, null, amp));
      D(10, (x) => T(x, "expense", 120000, ew, "اتصالات وإنترنت", null, null, net));
      if (k % 2 === 0) D(15, (x) => T(x, "income", int(600, 1500) * 1000, cash, "عمل إضافي", "شغل إضافي"));
      if (k === 2) D(20, (x) => T(x, "income", 1000000, ew, "حوالة من الخارج", "حوالة من أخي"));
      D(25, (x) => T(x, "transfer", 500000, ew, null, "ادخار الشهر", save));
      for (let day = 1; day <= 28; day += int(1, 3)) {
        D(day, (x) => T(x, "expense", int(40, 140) * 1000, cash, "طعام وخضار", ["خضار وفواكه", "لحمة", "مونة", "خبز وحليب"][int(0, 3)]));
        if (rnd() < 0.35) D(day, (x) => T(x, "expense", int(15, 60) * 1000, cash, "مواصلات وبنزين", "تكسي / سرفيس"));
      }
      D(int(8, 26), (x) => T(x, "expense", int(150, 450) * 1000, cash, "مطاعم وطلعات", "عشاء مع العيلة"));
      if (rnd() < 0.6) D(int(3, 25), (x) => T(x, "expense", int(80, 300) * 1000, cash, "صحة وأدوية", "صيدلية"));
      if (rnd() < 0.5) D(int(3, 25), (x) => T(x, "expense", int(200, 600) * 1000, ew, "ملابس", null));
      D(int(3, 25), (x) => T(x, "expense", int(50, 150) * 1000, cash, "صدقات وزكاة", null));
      D(12, (x) => T(x, "expense", 300000, cash, "ماء وغاز ومازوت", "جرة غاز ومازوت"));
      if (k === 4) D(6, (x) => T(x, "expense", 900000, cash, "مدارس وتعليم", "قرطاسية ودورات"));
    }
    // debts
    const d1 = Number(run("INSERT INTO debts (person, phone, direction, date, due_date, note) VALUES ('أبو علي (الجار)', '0933112233', 'lent', ?, ?, 'سلفة لتصليح سيارته')", addDays(today(), -50), addDays(today(), 10)).lastInsertRowid);
    run("INSERT INTO transactions (date, type, amount, wallet_id, debt_id) VALUES (?, 'debt_out', 1000000, ?, ?)", addDays(today(), -50), cash, d1);
    run("INSERT INTO transactions (date, type, amount, wallet_id, debt_id, note) VALUES (?, 'debt_in', 400000, ?, ?, 'دفعة أولى')", addDays(today(), -15), cash, d1);
    const d2 = Number(run("INSERT INTO debts (person, direction, date, note) VALUES ('خالي أبو محمود', 'borrowed', ?, 'مساعدة بإيجار السنة')", addDays(today(), -120)).lastInsertRowid);
    run("INSERT INTO transactions (date, type, amount, wallet_id, debt_id) VALUES (?, 'debt_in', 3000000, NULL, ?)", addDays(today(), -120), d2);
    run("INSERT INTO transactions (date, type, amount, wallet_id, debt_id, note) VALUES (?, 'debt_out', 1000000, ?, ?, 'قسط')", addDays(today(), -30), ew, d2);
    const d3 = Number(run("INSERT INTO debts (person, phone, direction, date, due_date) VALUES ('سامر (زميل العمل)', '0944556677', 'lent', ?, ?)", addDays(today(), -40), addDays(today(), -5)).lastInsertRowid);
    run("INSERT INTO transactions (date, type, amount, wallet_id, debt_id) VALUES (?, 'debt_out', 250000, ?, ?)", addDays(today(), -40), cash, d3);
    // goals
    const g1 = Number(run("INSERT INTO goals (name, icon, target) VALUES ('صندوق الطوارئ', '🛟', 10000000)").lastInsertRowid);
    const g2 = Number(run("INSERT INTO goals (name, icon, target, target_date) VALUES ('مصاريف العيد', '🌙', 2000000, ?)", addDays(today(), 90)).lastInsertRowid);
    for (let k = 0; k < 5; k++) run("INSERT INTO goal_moves (goal_id, date, amount) VALUES (?,?,?)", g1, addDays(today(), -30 * k), 500000);
    run("INSERT INTO goal_moves (goal_id, date, amount) VALUES (?,?,?)", g2, addDays(today(), -10), 600000);
  });
  return "تم تحميل بيانات تجريبية لـ 6 أشهر: راتب، مصاريف يومية، التزامات، ديون وأهداف";
}
