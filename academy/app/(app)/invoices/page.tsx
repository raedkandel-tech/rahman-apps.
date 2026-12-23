"use client";
import { useSP } from "@/lib/page";
import { ExcelBar } from "@/components/ExcelTools";
import Link from "next/link";
import { all, getSettings } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { INVOICE_SELECT, type InvoiceRow } from "@/lib/finance";
import { dateLabel, INVOICE_STATUS, moneyC, moneyMulti, monthLabel, shiftMonth, sumByCur, thisMonth, today } from "@/lib/utils";
import { Badge, Empty, Field, Flash, PageHeader, StatusBadge, TableWrap } from "@/components/ui";
import { AutoSubmitSelect, SubmitButton } from "@/components/client";
import { I } from "@/components/icons";
import { createInvoice, generateInvoices } from "./actions";

export default function Invoices() {
  const searchParams = useSP() as Record<string, string | undefined>;
  requireUser("finance");
  const sp = searchParams;
  void getSettings;
  const period = sp.period ?? (sp.status === "open" ? "" : thisMonth());
  const where: string[] = [];
  const params: string[] = [];
  if (period) { where.push("i.period = ?"); params.push(period); }
  if (sp.status === "open") where.push("i.status IN ('unpaid','partial')");
  else if (sp.status === "overdue") where.push("i.status IN ('unpaid','partial') AND i.due_date < date('now','localtime')");
  else if (sp.status) { where.push("i.status = ?"); params.push(sp.status); }
  if (sp.q) { where.push("(s.name LIKE ? OR i.number LIKE ?)"); params.push(`%${sp.q}%`, `%${sp.q}%`); }
  const rows = all<InvoiceRow>(`${INVOICE_SELECT} ${where.length ? "WHERE " + where.join(" AND ") : ""} ORDER BY i.period DESC, s.name`, ...params);
  const live = rows.filter((r) => r.status !== "cancelled");
  const sum = (k: "net" | "paid" | "balance") => sumByCur(live, (r) => r[k], (r) => r.currency);
  const months = Array.from({ length: 13 }, (_, i) => shiftMonth(thisMonth(), 1 - i));
  const students = all<{ id: number; name: string }>("SELECT id, name FROM students WHERE status != 'left' ORDER BY name");

  return (
    <div>
      <PageHeader title="الفواتير" subtitle="إصدار الفواتير الشهرية ومتابعة التحصيل"
        actions={<ExcelBar ids={["invoices"]} />} />
      <Flash msg={sp.ok} />

      <div className="mb-6 grid gap-4 lg:grid-cols-2">
        <form action={generateInvoices} className="card card-pad flex flex-wrap items-end gap-3 border-gold-300 bg-gold-50/40">
          <div className="flex-1 min-w-48">
            <p className="mb-2 font-bold text-brand-900">إصدار فواتير الشهر تلقائياً</p>
            <p className="mb-3 text-xs text-stone-500">تُنشأ فاتورة لكل طالب نشط لا يملك فاتورة لهذا الشهر، حسب رسومه وخصمه.</p>
            <select name="period" defaultValue={thisMonth()} className="input">{months.map((m) => <option key={m} value={m}>{monthLabel(m)}</option>)}</select>
          </div>
          <SubmitButton className="btn-gold" pendingText="جارٍ الإصدار...">إصدار الفواتير</SubmitButton>
        </form>
        <details className="card">
          <summary className="flex cursor-pointer list-none items-center gap-2 px-5 py-4 font-bold text-brand-800">{I.plus} فاتورة يدوية (رسوم تسجيل، كتب، اختبار...)</summary>
          <form action={createInvoice} className="grid gap-3 border-t border-stone-100 p-5 sm:grid-cols-2">
            <Field label="الطالب *" className="sm:col-span-2"><select name="student_id" required className="input"><option value="">— اختر —</option>{students.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>
            <Field label="البيان"><input name="description" className="input" placeholder="رسوم تسجيل" /></Field>
            <Field label="الشهر"><input name="period" type="month" defaultValue={thisMonth()} className="input" /></Field>
            <Field label="المبلغ *"><input name="amount" type="number" step="0.01" min={0.01} required className="input" /></Field>
            <Field label="العملة"><select name="currency" defaultValue="" className="input"><option value="">حسب عملة الطالب</option><option value="USD">دولار ($)</option><option value="SYP">ليرة سورية (ل.س)</option></select></Field>
            <Field label="خصم"><input name="discount" type="number" step="0.01" min={0} defaultValue={0} className="input" /></Field>
            <Field label="تاريخ الإصدار"><input name="issue_date" type="date" defaultValue={today()} className="input" /></Field>
            <Field label="تاريخ الاستحقاق"><input name="due_date" type="date" className="input" /></Field>
            <div className="sm:col-span-2"><SubmitButton>إنشاء الفاتورة</SubmitButton></div>
          </form>
        </details>
      </div>

      <form className="card mb-4 flex flex-wrap items-end gap-3 p-4">
        <div className="min-w-44 flex-1"><label className="label">بحث</label><input name="q" defaultValue={sp.q} className="input" placeholder="اسم الطالب أو رقم الفاتورة" /></div>
        <div><label className="label">الشهر</label>
          <AutoSubmitSelect name="period" defaultValue={period} className="input"><option value="">كل الأشهر</option>{months.map((m) => <option key={m} value={m}>{monthLabel(m)}</option>)}</AutoSubmitSelect></div>
        <div><label className="label">الحالة</label>
          <AutoSubmitSelect name="status" defaultValue={sp.status ?? ""} className="input">
            <option value="">الكل</option><option value="open">غير مسددة بالكامل</option><option value="overdue">متأخرة</option>
            {Object.entries(INVOICE_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
          </AutoSubmitSelect></div>
        <button className="btn-primary">عرض</button>
      </form>

      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        {([["إجمالي المطلوب", sum("net"), "text-stone-900"], ["المحصّل", sum("paid"), "text-brand-700"], ["المتبقي", sum("balance"), "text-red-600"]] as const).map(([l, v, c]) => (
          <div key={l} className="card px-4 py-3"><p className="text-xs text-stone-500">{l}</p><p className={`text-xl font-bold tabular-nums ${c}`}>{moneyMulti(v)}</p></div>
        ))}
      </div>

      <div className="card overflow-hidden">
        {rows.length === 0 ? <Empty>لا توجد فواتير — اضغط «إصدار الفواتير» لإنشاء فواتير الشهر</Empty> : (
          <TableWrap><table className="table">
            <thead><tr><th>رقم الفاتورة</th><th>الطالب</th><th>الشهر</th><th>الصافي</th><th>المدفوع</th><th>المتبقي</th><th>الاستحقاق</th><th>الحالة</th><th></th></tr></thead>
            <tbody>{rows.map((i) => (
              <tr key={i.id} className={i.status === "cancelled" ? "opacity-50" : ""}>
                <td><Link href={`/invoices/view?id=${i.id}`} className="link" dir="ltr">{i.number}</Link></td>
                <td><Link href={`/students/view?id=${i.student_id}`} className="hover:underline">{i.student_name}</Link></td>
                <td className="whitespace-nowrap">{monthLabel(i.period)}</td>
                <td className="tabular-nums">{moneyC(i.net, i.currency)}</td>
                <td className="tabular-nums text-brand-700">{moneyC(i.paid, i.currency)}</td>
                <td className="tabular-nums font-semibold">{i.status === "cancelled" ? "—" : moneyC(i.balance, i.currency)}</td>
                <td className="whitespace-nowrap">{dateLabel(i.due_date)}</td>
                <td>{i.overdue ? <Badge tone="red">متأخرة</Badge> : <StatusBadge map={INVOICE_STATUS} value={i.status} />}</td>
                <td className="text-left whitespace-nowrap">{(i.status === "unpaid" || i.status === "partial") && <Link href={`/payments?new=1&invoice=${i.id}`} className="btn-ghost btn-sm">تسديد</Link>}</td>
              </tr>))}</tbody>
          </table></TableWrap>
        )}
      </div>
    </div>
  );
}
