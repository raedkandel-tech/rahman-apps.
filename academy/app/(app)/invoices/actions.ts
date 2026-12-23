import { redirect } from "@/lib/nav";
import { get, run, nextNumber, getSettings, logActivity } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { generateMonthlyInvoices, refreshInvoiceStatus } from "@/lib/finance";
import { addDays, curOf, monthLabel, num, optStr, str, today } from "@/lib/utils";

export async function generateInvoices(fd: FormData) {
  const u = await requireUser("finance");
  const period = str(fd, "period");
  if (!/^\d{4}-\d{2}$/.test(period)) throw new Error("شهر غير صالح");
  const n = generateMonthlyInvoices(period);
  logActivity(u.id, `توليد فواتير ${period}: ${n}`);
  redirect(`/invoices?period=${period}&ok=${encodeURIComponent(n ? `تم إصدار ${n} فاتورة لشهر ${monthLabel(period)}` : "كل الطلاب النشطين لديهم فواتير لهذا الشهر")}`);
}

export async function createInvoice(fd: FormData) {
  const u = await requireUser("finance");
  const studentId = Number(str(fd, "student_id"));
  const amount = num(fd, "amount");
  if (!studentId || amount <= 0) throw new Error("اختر الطالب وأدخل مبلغاً صحيحاً");
  const issue = str(fd, "issue_date") || today();
  const due = str(fd, "due_date") || addDays(issue, parseInt(getSettings().invoice_due_days || "7", 10));
  const cur = curOf(str(fd, "currency") || get<{ c: string }>("SELECT currency AS c FROM students WHERE id = ?", studentId)?.c);
  const r = run(
    `INSERT INTO invoices (number, student_id, period, description, amount, discount, issue_date, due_date, notes, currency) VALUES (?,?,?,?,?,?,?,?,?,?)`,
    nextNumber("invoices", "invoice_prefix"), studentId, str(fd, "period") || issue.slice(0, 7),
    optStr(fd, "description") ?? "رسوم", amount, Math.min(amount, Math.max(0, num(fd, "discount"))), issue, due, optStr(fd, "notes"), cur,
  );
  logActivity(u.id, `فاتورة يدوية #${r.lastInsertRowid}`, "invoices", Number(r.lastInsertRowid), `المبلغ: ${amount} ${cur}`);
  redirect(`/invoices/view?id=${r.lastInsertRowid}&ok=${encodeURIComponent("تم إنشاء الفاتورة")}`);
}

export async function cancelInvoice(id: number) {
  const u = await requireUser("finance");
  const paid = get<{ v: number }>("SELECT COALESCE(SUM(amount),0) AS v FROM payments WHERE invoice_id = ?", id)!.v;
  if (paid > 0) redirect(`/invoices/view?id=${id}&ok=${encodeURIComponent("لا يمكن إلغاء فاتورة عليها دفعات — احذف الدفعات أولاً")}`);
  const inv = get<{ number: string; amount: number; currency: string; name: string }>("SELECT i.number, i.amount, i.currency, s.name FROM invoices i JOIN students s ON s.id = i.student_id WHERE i.id = ?", id);
  run("UPDATE invoices SET status = 'cancelled' WHERE id = ?", id);
  logActivity(u.id, `إلغاء فاتورة ${inv?.number ?? "#" + id}`, "invoices", id, inv ? `${inv.name} — ${inv.amount} ${inv.currency}` : null);
  redirect(`/invoices/view?id=${id}&ok=${encodeURIComponent("تم إلغاء الفاتورة")}`);
}

export async function restoreInvoice(id: number) {
  run("UPDATE invoices SET status = 'unpaid' WHERE id = ?", id);
  refreshInvoiceStatus(id);
  redirect(`/invoices/view?id=${id}&ok=${encodeURIComponent("تمت إعادة تفعيل الفاتورة")}`);
}

export async function deleteInvoice(id: number) {
  const u = await requireUser("finance");
  const inv = get<{ number: string; amount: number; currency: string; period: string; name: string }>("SELECT i.number, i.amount, i.currency, i.period, s.name FROM invoices i JOIN students s ON s.id = i.student_id WHERE i.id = ?", id);
  run("UPDATE payments SET invoice_id = NULL WHERE invoice_id = ?", id);
  run("DELETE FROM invoices WHERE id = ?", id);
  logActivity(u.id, `حذف فاتورة ${inv?.number ?? "#" + id}`, "invoices", id, inv ? `${inv.name} — ${inv.period} — ${inv.amount} ${inv.currency}` : null);
  redirect(`/invoices?ok=${encodeURIComponent("تم حذف الفاتورة")}`);
}
