"use client";
import { useSP } from "@/lib/page";
import { ExcelBar } from "@/components/ExcelTools";
import Link from "next/link";
import { all, getSettings } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { INVOICE_SELECT, type InvoiceRow } from "@/lib/finance";
import { dateLabel, moneyC, moneyMulti, sumByCur, monthLabel, PAYMENT_METHODS, shiftMonth, thisMonth, today } from "@/lib/utils";
import { Empty, Field, Flash, PageHeader, TableWrap } from "@/components/ui";
import { AutoSubmitSelect, SubmitButton } from "@/components/client";
import { I } from "@/components/icons";
import { createPayment } from "./actions";

export default function Payments() {
  const searchParams = useSP() as Record<string, string | undefined>;
  requireUser("finance");
  const sp = searchParams;
  void getSettings;
  const period = sp.period ?? thisMonth();
  const where: string[] = [];
  const params: string[] = [];
  if (period) { where.push("substr(p.date,1,7) = ?"); params.push(period); }
  if (sp.method) { where.push("p.method = ?"); params.push(sp.method); }
  const rows = all<{ id: number; receipt_no: string; amount: number; currency: string; method: string; date: string; reference: string | null; student: string; student_id: number; invoice_number: string | null; invoice_id: number | null; by: string | null }>(
    `SELECT p.*, s.name AS student, i.number AS invoice_number, u.name AS by FROM payments p JOIN students s ON s.id = p.student_id
       LEFT JOIN invoices i ON i.id = p.invoice_id LEFT JOIN users u ON u.id = p.created_by
      ${where.length ? "WHERE " + where.join(" AND ") : ""} ORDER BY p.date DESC, p.id DESC`, ...params);
  const total = sumByCur(rows, (r) => r.amount, (r) => r.currency);
  const methods = [...new Set(rows.map((r) => r.method))];
  const byMethod = methods.map((m) => [m, sumByCur(rows.filter((r) => r.method === m), (r) => r.amount, (r) => r.currency)] as const);
  const months = Array.from({ length: 13 }, (_, i) => shiftMonth(thisMonth(), -i));

  const showForm = sp.new === "1";
  const openInvoices = showForm
    ? all<InvoiceRow>(`${INVOICE_SELECT} WHERE i.status IN ('unpaid','partial') ${sp.student ? "AND i.student_id = ?" : ""} ORDER BY s.name, i.period`, ...(sp.student ? [Number(sp.student)] : []))
    : [];
  const preInv = sp.invoice ? openInvoices.find((i) => i.id === Number(sp.invoice)) ?? null : openInvoices.length === 1 && sp.student ? openInvoices[0] : null;
  const students = showForm ? all<{ id: number; name: string }>("SELECT id, name FROM students ORDER BY name") : [];

  return (
    <div>
      <PageHeader title="المقبوضات" subtitle="كل الدفعات المستلمة من الطلاب"
        actions={<>
          <ExcelBar ids={["payments"]} />
          {!showForm && <Link href="/payments?new=1" className="btn-gold">{I.plus} تسجيل دفعة</Link>}
        </>} />
      <Flash msg={sp.ok} />

      {showForm && (
        <form action={createPayment} className="card card-pad mb-6 border-gold-300">
          <div className="mb-4 flex items-center justify-between"><h2 className="font-bold text-brand-900">تسجيل دفعة جديدة</h2><Link href="/payments" className="text-sm text-stone-500 hover:underline">إغلاق ✕</Link></div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Field label="الفاتورة" className="sm:col-span-2">
              <select name="invoice_id" defaultValue={preInv?.id ?? ""} className="input">
                <option value="">— دفعة بدون فاتورة (حدد الطالب) —</option>
                {openInvoices.map((i) => <option key={i.id} value={i.id}>{i.student_name} — {monthLabel(i.period)} — متبقٍّ {moneyC(i.balance, i.currency)} ({i.number})</option>)}
              </select>
            </Field>
            <Field label="الطالب (إن لم تُحدد فاتورة)">
              <select name="student_id" defaultValue={sp.student ?? ""} className="input"><option value="">—</option>{students.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
            </Field>
            <Field label="المبلغ *"><input name="amount" type="number" step="0.01" min={0.01} required defaultValue={preInv ? preInv.balance : ""} className="input text-lg font-bold" /></Field>
            <Field label="العملة (بدون فاتورة)"><select name="currency" defaultValue="" className="input"><option value="">عملة الفاتورة / الطالب</option><option value="USD">دولار ($)</option><option value="SYP">ليرة سورية (ل.س)</option></select></Field>
            <Field label="طريقة الدفع"><select name="method" className="input">{PAYMENT_METHODS.map((m) => <option key={m}>{m}</option>)}</select></Field>
            <Field label="تاريخ الدفع"><input name="date" type="date" defaultValue={today()} className="input" /></Field>
            <Field label="رقم العملية / المرجع"><input name="reference" className="input" dir="ltr" /></Field>
            <Field label="ملاحظات" className="sm:col-span-2"><input name="notes" className="input" /></Field>
          </div>
          <div className="mt-5"><SubmitButton className="btn-gold">حفظ وإصدار سند قبض</SubmitButton></div>
        </form>
      )}

      <form className="card mb-4 flex flex-wrap items-end gap-3 p-4">
        <div><label className="label">الشهر</label><AutoSubmitSelect name="period" defaultValue={period} className="input"><option value="">كل الأشهر</option>{months.map((m) => <option key={m} value={m}>{monthLabel(m)}</option>)}</AutoSubmitSelect></div>
        <div><label className="label">طريقة الدفع</label><AutoSubmitSelect name="method" defaultValue={sp.method ?? ""} className="input"><option value="">الكل</option>{PAYMENT_METHODS.map((m) => <option key={m}>{m}</option>)}</AutoSubmitSelect></div>
        <div className="mr-auto flex flex-wrap gap-4 text-sm">
          <span>الإجمالي: <b className="text-lg text-brand-700 tabular-nums">{moneyMulti(total)}</b></span>
          {byMethod.map(([m, v]) => <span key={m} className="text-stone-500">{m}: <b className="tabular-nums text-stone-700">{moneyMulti(v)}</b></span>)}
        </div>
      </form>

      <div className="card overflow-hidden">
        {rows.length === 0 ? <Empty>لا توجد دفعات في هذه الفترة</Empty> : (
          <TableWrap><table className="table">
            <thead><tr><th>سند القبض</th><th>التاريخ</th><th>الطالب</th><th>الفاتورة</th><th>الطريقة</th><th>المبلغ</th><th>بواسطة</th></tr></thead>
            <tbody>{rows.map((p) => (
              <tr key={p.id}>
                <td><Link href={`/payments/view?id=${p.id}`} className="link" dir="ltr">{p.receipt_no}</Link></td>
                <td className="whitespace-nowrap">{dateLabel(p.date)}</td>
                <td><Link href={`/students/view?id=${p.student_id}`} className="hover:underline">{p.student}</Link></td>
                <td>{p.invoice_id ? <Link href={`/invoices/view?id=${p.invoice_id}`} className="hover:underline" dir="ltr">{p.invoice_number}</Link> : "—"}</td>
                <td>{p.method}</td>
                <td className="font-semibold tabular-nums text-brand-700">{moneyC(p.amount, p.currency)}</td>
                <td className="text-xs text-stone-500">{p.by ?? "—"}</td>
              </tr>))}</tbody>
          </table></TableWrap>
        )}
      </div>
    </div>
  );
}
