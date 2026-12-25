import { redirect } from "@/lib/nav";
import { get, run, tx, nextNumber, logActivity } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { refreshInvoiceStatus } from "@/lib/finance";
import { curOf, num, optInt, optStr, str, today } from "@/lib/utils";

export async function createPayment(fd: FormData) {
  const u = await requireUser("finance");
  const invoiceId = optInt(fd, "invoice_id");
  let studentId = optInt(fd, "student_id");
  if (invoiceId) studentId = get<{ s: number }>("SELECT student_id AS s FROM invoices WHERE id = ?", invoiceId)?.s ?? studentId;
  const amount = num(fd, "amount");
  if (!studentId) throw new Error("اختر فاتورة أو طالباً");
  if (amount <= 0) throw new Error("أدخل مبلغاً صحيحاً");
  // a payment against an invoice is in the invoice's currency; otherwise as chosen (or the student's)
  const cur = curOf(invoiceId
    ? get<{ c: string }>("SELECT currency AS c FROM invoices WHERE id = ?", invoiceId)?.c
    : str(fd, "currency") || get<{ c: string }>("SELECT currency AS c FROM students WHERE id = ?", studentId)?.c);
  const id = tx(() => {
    const r = run(
      `INSERT INTO payments (receipt_no, invoice_id, student_id, amount, method, reference, date, notes, created_by, currency) VALUES (?,?,?,?,?,?,?,?,?,?)`,
      nextNumber("payments", "receipt_prefix"), invoiceId, studentId, amount, str(fd, "method") || "أخرى",
      optStr(fd, "reference"), str(fd, "date") || today(), optStr(fd, "notes"), u.id, cur,
    );
    if (invoiceId) refreshInvoiceStatus(invoiceId);
    return Number(r.lastInsertRowid);
  });
  const sn = get<{ n: string }>("SELECT name AS n FROM students WHERE id = ?", studentId)?.n ?? `#${studentId}`;
  logActivity(u.id, `تسجيل دفعة ${amount} ${cur} — ${sn}`, "payments", id);
  redirect(`/payments/view?id=${id}&ok=${encodeURIComponent("تم تسجيل الدفعة بنجاح")}`);
}

export async function deletePayment(id: number) {
  const u = await requireUser("finance");
  const p = get<{ invoice_id: number | null; amount: number; currency: string; receipt_no: string; date: string; name: string }>(
    "SELECT p.invoice_id, p.amount, p.currency, p.receipt_no, p.date, s.name FROM payments p JOIN students s ON s.id = p.student_id WHERE p.id = ?", id);
  if (!p) redirect("/payments");
  run("DELETE FROM payments WHERE id = ?", id);
  if (p.invoice_id) refreshInvoiceStatus(p.invoice_id);
  logActivity(u.id, `حذف دفعة ${p.receipt_no}`, "payments", id, `${p.name} — ${p.amount} ${p.currency} — ${p.date}`);
  redirect(`/payments?ok=${encodeURIComponent("تم حذف الدفعة")}`);
}

/** change a recorded payment: its number, amount, currency, method, date, reference, notes or invoice */
export async function updatePayment(id: number, fd: FormData) {
  const u = await requireUser("finance");
  const old = get<{ receipt_no: string; invoice_id: number | null; student_id: number; amount: number; currency: string; method: string; date: string }>(
    "SELECT receipt_no, invoice_id, student_id, amount, currency, method, date FROM payments WHERE id = ?", id);
  if (!old) redirect("/payments");
  const back = (m: string) => redirect(`/payments/view?id=${id}&edit=1&err=${encodeURIComponent(m)}`);
  const receipt = str(fd, "receipt_no").trim();
  const amount = num(fd, "amount");
  const invoiceId = optInt(fd, "invoice_id");
  if (!receipt) back("اكتب رقم السند");
  if (amount <= 0) back("أدخل مبلغاً صحيحاً");
  if (get("SELECT 1 FROM payments WHERE receipt_no = ? AND id <> ?", receipt, id)) back("رقم السند مستخدم في دفعة أخرى");
  let cur = curOf(str(fd, "currency") || old!.currency);
  if (invoiceId) {
    const inv = get<{ c: string; s: number }>("SELECT currency AS c, student_id AS s FROM invoices WHERE id = ?", invoiceId);
    if (!inv || inv.s !== old!.student_id) back("الفاتورة لا تخص هذا الطالب");
    if (curOf(inv!.c) !== cur) back("عملة الدفعة يجب أن تطابق عملة الفاتورة، أو اختر «دفعة بدون فاتورة»");
    cur = curOf(inv!.c);
  }
  tx(() => {
    run("UPDATE payments SET receipt_no = ?, invoice_id = ?, amount = ?, currency = ?, method = ?, reference = ?, date = ?, notes = ? WHERE id = ?",
      receipt, invoiceId, amount, cur, str(fd, "method") || old!.method, optStr(fd, "reference"), str(fd, "date") || old!.date, optStr(fd, "notes"), id);
    if (old!.invoice_id) refreshInvoiceStatus(old!.invoice_id);
    if (invoiceId && invoiceId !== old!.invoice_id) refreshInvoiceStatus(invoiceId);
  });
  logActivity(u.id, `تعديل دفعة ${receipt}`, "payments", id, `كانت: ${old!.receipt_no} — ${old!.amount} ${old!.currency} — ${old!.method} — ${old!.date}`);
  redirect(`/payments/view?id=${id}&ok=${encodeURIComponent("تم حفظ التعديل")}`);
}
