import { all, get, run, tx, nextNumber, getSettings } from "./db";
import { addDays, curOf, today, zeroTotals, type Cur, type Totals } from "./utils";

export type InvoiceRow = {
  id: number;
  number: string;
  student_id: number;
  student_name: string;
  student_phone: string | null;
  period: string;
  description: string | null;
  amount: number;
  discount: number;
  net: number;
  paid: number;
  balance: number;
  issue_date: string;
  due_date: string;
  status: string;
  overdue: number;
  currency: string;
};

export const INVOICE_SELECT = `
  SELECT i.*, s.name AS student_name, s.phone AS student_phone,
         (i.amount - i.discount) AS net,
         COALESCE((SELECT SUM(p.amount) FROM payments p WHERE p.invoice_id = i.id), 0) AS paid,
         (i.amount - i.discount) - COALESCE((SELECT SUM(p.amount) FROM payments p WHERE p.invoice_id = i.id), 0) AS balance,
         CASE WHEN i.status IN ('unpaid','partial') AND i.due_date < date('now','localtime') THEN 1 ELSE 0 END AS overdue
    FROM invoices i JOIN students s ON s.id = i.student_id`;

export function refreshInvoiceStatus(invoiceId: number) {
  const inv = get<{ net: number; paid: number; status: string }>(
    `SELECT (amount - discount) AS net,
            COALESCE((SELECT SUM(amount) FROM payments WHERE invoice_id = invoices.id), 0) AS paid,
            status
       FROM invoices WHERE id = ?`,
    invoiceId,
  );
  if (!inv || inv.status === "cancelled") return;
  const status = inv.paid <= 0.0001 ? "unpaid" : inv.paid + 0.0001 >= inv.net ? "paid" : "partial";
  run("UPDATE invoices SET status = ? WHERE id = ?", status, invoiceId);
}

/** Create one monthly invoice for each active student who has none for that period. */
export function generateMonthlyInvoices(period: string): number {
  const s = getSettings();
  const due = parseInt(s.invoice_due_days || "7", 10) || 7;
  const issue = today();
  const students = all<{ id: number; monthly_fee: number; discount: number; currency: string }>(
    `SELECT id, monthly_fee, discount, currency FROM students
      WHERE status = 'active' AND monthly_fee > 0
        AND id NOT IN (SELECT student_id FROM invoices WHERE period = ? AND status != 'cancelled')`,
    period,
  );
  return tx(() => {
    for (const st of students) {
      run(
        `INSERT INTO invoices (number, student_id, period, description, amount, discount, issue_date, due_date, currency)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        nextNumber("invoices", "invoice_prefix"),
        st.id,
        period,
        "رسوم الاشتراك الشهري",
        st.monthly_fee,
        Math.min(st.discount, st.monthly_fee),
        issue,
        addDays(issue, due),
        curOf(st.currency),
      );
    }
    return students.length;
  });
}

export type PayrollRow = {
  teacher_id: number;
  name: string;
  pay_type: string;
  pay_rate: number;
  pay_currency: string;
  sessions: number;
  students: number;
  due: number;
  paid: number;
  remaining: number;
  phone: string | null;
};

/** Payable sessions = student attended, or student absent without excuse. */
export function payroll(period: string): PayrollRow[] {
  const rows = all<Omit<PayrollRow, "due" | "remaining">>(
    `SELECT t.id AS teacher_id, t.name, t.pay_type, t.pay_rate, t.pay_currency, t.phone,
            (SELECT COUNT(*) FROM session_reports r
              WHERE r.teacher_id = t.id AND substr(r.date,1,7) = ? AND r.attendance IN ('present','absent')) AS sessions,
            (SELECT COUNT(*) FROM students s WHERE s.teacher_id = t.id AND s.status = 'active') AS students,
            COALESCE((SELECT SUM(e.amount) FROM expenses e WHERE e.teacher_id = t.id AND e.period = ? AND e.currency = t.pay_currency), 0) AS paid
       FROM teachers t
      WHERE t.status = 'active'
         OR EXISTS (SELECT 1 FROM expenses e WHERE e.teacher_id = t.id AND e.period = ?)
      ORDER BY t.name`,
    period,
    period,
    period,
  );
  return rows.map((r) => {
    const due = r.pay_type === "monthly" ? r.pay_rate : r.sessions * r.pay_rate;
    return { ...r, due, remaining: Math.max(0, due - r.paid) };
  });
}

/** Totals of one month in one currency (the two currencies are never added together). */
export function monthTotals(period: string, cur: Cur = "USD") {
  const income = get<{ v: number }>("SELECT COALESCE(SUM(amount),0) AS v FROM payments WHERE substr(date,1,7) = ? AND currency = ?", period, cur)!.v;
  const expenses = get<{ v: number }>("SELECT COALESCE(SUM(amount),0) AS v FROM expenses WHERE substr(date,1,7) = ? AND currency = ?", period, cur)!.v;
  const billed = get<{ v: number }>(
    "SELECT COALESCE(SUM(amount - discount),0) AS v FROM invoices WHERE period = ? AND status != 'cancelled' AND currency = ?",
    period,
    cur,
  )!.v;
  return { income, expenses, net: income - expenses, billed };
}

/** Unpaid amounts, per currency. */
export function outstanding() {
  const rows = all<{ currency: string; total: number; count: number; overdue: number }>(
    `SELECT currency, COALESCE(SUM(balance),0) AS total, COUNT(*) AS count, COALESCE(SUM(overdue),0) AS overdue
       FROM (${INVOICE_SELECT} WHERE i.status IN ('unpaid','partial')) GROUP BY currency`,
  );
  const total: Totals = zeroTotals();
  let count = 0, overdue = 0;
  for (const r of rows) { total[curOf(r.currency)] += r.total; count += r.count; overdue += r.overdue; }
  return { total, count, overdue };
}

/** Which currencies have any money in them (to show only what is used). */
export function usedCurrencies(): Cur[] {
  const r = all<{ c: string }>("SELECT DISTINCT currency AS c FROM invoices UNION SELECT DISTINCT currency FROM payments UNION SELECT DISTINCT currency FROM expenses UNION SELECT DISTINCT currency FROM students");
  const set = new Set(r.map((x) => curOf(x.c)));
  return (["USD", "SYP"] as Cur[]).filter((c) => c === "USD" || set.has(c));
}
