"use client";
import { useSP, usePageParams } from "@/lib/page";
import Link from "next/link";
import { notFound } from "@/lib/nav";
import { all, get, getSettings } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { moneyC, dateLabel, monthLabel, waLink, PAYMENT_METHODS } from "@/lib/utils";
import { Field, Flash } from "@/components/ui";
import { ConfirmButton, PrintButton, SubmitButton } from "@/components/client";
import DocHeader from "@/components/DocHeader";
import { I } from "@/components/icons";
import { deletePayment, updatePayment } from "../actions";

export default function Receipt() {
  const searchParams = useSP() as { ok?: string; err?: string; edit?: string };
  const params = usePageParams();
  requireUser("finance");
  const id = Number((params).id);
  const sp = searchParams;
  const s = getSettings();
  const p = get<{ receipt_no: string; amount: number; currency: string; method: string; reference: string | null; date: string; notes: string | null; student: string; phone: string | null; student_id: number; invoice_id: number | null; invoice_number: string | null; period: string | null; by: string | null }>(
    `SELECT p.*, s.name AS student, s.phone, i.number AS invoice_number, i.period, u.name AS by FROM payments p JOIN students s ON s.id = p.student_id
       LEFT JOIN invoices i ON i.id = p.invoice_id LEFT JOIN users u ON u.id = p.created_by WHERE p.id = ?`, id);
  if (!p) notFound();
  const editing = sp.edit === "1";
  const invoices = editing ? all<{ id: number; number: string; period: string; currency: string }>("SELECT id, number, period, currency FROM invoices WHERE student_id = ? ORDER BY period DESC", p.student_id) : [];
  const methods = PAYMENT_METHODS.includes(p.method) ? PAYMENT_METHODS : [p.method, ...PAYMENT_METHODS];
  const msg = `السلام عليكم، تم استلام مبلغ ${moneyC(p.amount, p.currency)} من الطالب/ة ${p.student}${p.period ? ` عن ${monthLabel(p.period)}` : ""}. رقم السند ${p.receipt_no}. جزاكم الله خيراً — ${s.academy_name}`;
  const wa = waLink(p.phone, msg);
  return (
    <div>
      <div className="no-print mb-5 flex flex-wrap items-center justify-between gap-3">
        <Link href="/payments" className="link text-sm">→ العودة للمقبوضات</Link>
        <div className="flex gap-2"><Link href={editing ? `/payments/view?id=${id}` : `/payments/view?id=${id}&edit=1`} className="btn-ghost" data-testid="pay-edit">{editing ? "إلغاء التعديل" : "تعديل"}</Link>{wa && <a href={wa} target="_blank" className="btn-ghost text-emerald-700">{I.whatsapp} إرسال للطالب</a>}<PrintButton /></div>
      </div>
      <Flash msg={sp.ok} />
      {sp.err && <div className="no-print mb-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{sp.err}</div>}
      {editing && (
        <form action={updatePayment.bind(null, id)} className="no-print card card-pad mx-auto mb-6 max-w-3xl border-gold-300" data-testid="pay-edit-form">
          <h2 className="mb-4 font-bold text-brand-900">تعديل الدفعة</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Field label="رقم السند"><input name="receipt_no" defaultValue={p.receipt_no} required dir="ltr" className="input" /></Field>
            <Field label="المبلغ"><input name="amount" type="number" step="0.01" min={0.01} required defaultValue={p.amount} className="input font-bold" /></Field>
            <Field label="العملة"><select name="currency" defaultValue={p.currency} className="input"><option value="USD">دولار ($)</option><option value="SYP">ليرة سورية (ل.س)</option></select></Field>
            <Field label="طريقة الدفع"><select name="method" defaultValue={p.method} className="input">{methods.map((m) => <option key={m}>{m}</option>)}</select></Field>
            <Field label="التاريخ"><input name="date" type="date" defaultValue={p.date} className="input" /></Field>
            <Field label="رقم العملية / المرجع"><input name="reference" defaultValue={p.reference ?? ""} dir="ltr" className="input" /></Field>
            <Field label="عن فاتورة" className="sm:col-span-2"><select name="invoice_id" defaultValue={p.invoice_id ?? ""} className="input">
              <option value="">— دفعة بدون فاتورة —</option>
              {invoices.map((i) => <option key={i.id} value={i.id}>{i.number} — {monthLabel(i.period)} ({i.currency === "USD" ? "$" : "ل.س"})</option>)}
            </select></Field>
            <Field label="ملاحظات"><input name="notes" defaultValue={p.notes ?? ""} className="input" /></Field>
          </div>
          <div className="mt-5"><SubmitButton className="btn-gold">حفظ التعديل</SubmitButton></div>
        </form>
      )}
      <article className="print-area card mx-auto max-w-3xl p-8 sm:p-10">
        <DocHeader s={s} title="سند قبض" number={p.receipt_no} />
        <div className="my-8 rounded-2xl border-2 border-dashed border-brand-200 bg-brand-50/50 p-6 text-center">
          <p className="text-sm text-stone-500">المبلغ المستلم</p>
          <p className="mt-1 text-4xl font-bold text-brand-800 tabular-nums">{moneyC(p.amount, p.currency)}</p>
        </div>
        <dl className="grid gap-x-8 gap-y-3 text-sm sm:grid-cols-2">
          {([["استلمنا من", p.student], ["التاريخ", dateLabel(p.date)], ["طريقة الدفع", p.method], ["رقم العملية", p.reference ?? "—"],
            ["عن فاتورة", p.invoice_number ? `${p.invoice_number}${p.period ? ` (${monthLabel(p.period)})` : ""}` : "دفعة عامة"], ["المستلم", p.by ?? "—"]] as const).map(([k, v]) => (
            <div key={k} className="flex justify-between border-b border-stone-100 pb-2"><dt className="text-stone-500">{k}</dt><dd className="font-semibold">{v}</dd></div>
          ))}
        </dl>
        {p.notes && <p className="mt-5 text-sm text-stone-600">ملاحظات: {p.notes}</p>}
        <div className="mt-14 flex justify-between text-sm text-stone-500"><span>توقيع المستلم: ..................</span><span>الختم</span></div>
        <p className="mt-10 border-t border-stone-200 pt-4 text-center font-display text-base text-brand-800">{s.invoice_footer}</p>
      </article>
      <form action={deletePayment.bind(null, id)} className="no-print mx-auto mt-6 max-w-3xl">
        <ConfirmButton message="حذف هذه الدفعة؟ سيُعاد احتساب حالة الفاتورة.">حذف الدفعة</ConfirmButton>
      </form>
    </div>
  );
}
