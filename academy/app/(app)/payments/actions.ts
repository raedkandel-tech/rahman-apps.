import { redirect } from "@/lib/nav";
import { get, run, tx, nextNumber, logActivity } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { refreshInvoiceStatus } from "@/lib/finance";
import { num, optInt, optStr, str, today } from "@/lib/utils";

export async function createPayment(fd: FormData) {
  const u = await requireUser("finance");
  const invoiceId = optInt(fd, "invoice_id");
  let studentId = optInt(fd, "student_id");
  if (invoiceId) studentId = get<{ s: number }>("SELECT student_id AS s FROM invoices WHERE id = ?", invoiceId)?.s ?? studentId;
  const amount = num(fd, "amount");
  if (!studentId) throw new Error("اختر فاتورة أو طالباً");
  if (amount <= 0) throw new Error("أدخل مبلغاً صحيحاً");
  const id = tx(() => {
    const r = run(
      `INSERT INTO payments (receipt_no, invoice_id, student_id, amount, method, reference, date, notes, created_by) VALUES (?,?,?,?,?,?,?,?,?)`,
      nextNumber("payments", "receipt_prefix"), invoiceId, studentId, amount, str(fd, "method") || "أخرى",
      optStr(fd, "reference"), str(fd, "date") || today(), optStr(fd, "notes"), u.id,
    );
    if (invoiceId) refreshInvoiceStatus(invoiceId);
    return Number(r.lastInsertRowid);
  });
  logActivity(u.id, `تسجيل دفعة ${amount} للطالب #${studentId}`);
  redirect(`/payments/view?id=${id}&ok=${encodeURIComponent("تم تسجيل الدفعة بنجاح")}`);
}

export async function deletePayment(id: number) {
  const u = await requireUser("finance");
  const p = get<{ invoice_id: number | null; amount: number }>("SELECT invoice_id, amount FROM payments WHERE id = ?", id);
  if (!p) redirect("/payments");
  run("DELETE FROM payments WHERE id = ?", id);
  if (p.invoice_id) refreshInvoiceStatus(p.invoice_id);
  logActivity(u.id, `حذف دفعة #${id} (${p.amount})`);
  redirect(`/payments?ok=${encodeURIComponent("تم حذف الدفعة")}`);
}
