"use client";
import { useSP, usePageParams } from "@/lib/page";
import Link from "next/link";
import { notFound } from "@/lib/nav";
import { all, get, getSettings } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { INVOICE_SELECT, type InvoiceRow } from "@/lib/finance";
import { moneyC, dateLabel, INVOICE_STATUS, monthLabel, waLink, fillTemplate } from "@/lib/utils";
import { Badge, Flash, StatusBadge } from "@/components/ui";
import { ConfirmButton, PrintButton } from "@/components/client";
import DocHeader from "@/components/DocHeader";
import { I } from "@/components/icons";
import { cancelInvoice, deleteInvoice, restoreInvoice } from "../actions";

export default function InvoicePage() {
  const searchParams = useSP() as { ok?: string };
  const params = usePageParams();
  requireUser("finance");
  const id = Number((params).id);
  const sp = searchParams;
  const s = getSettings();
  const inv = get<InvoiceRow & { notes: string | null }>(`${INVOICE_SELECT} WHERE i.id = ?`, id);
  if (!inv) notFound();
  const st = get<{ guardian_name: string | null; country: string | null; program: string | null; teacher: string | null }>(
    "SELECT s.guardian_name, s.country, p.name AS program, t.name AS teacher FROM students s LEFT JOIN programs p ON p.id = s.program_id LEFT JOIN teachers t ON t.id = s.teacher_id WHERE s.id = ?", inv.student_id)!;
  const pays = all<{ id: number; receipt_no: string; amount: number; method: string; date: string }>("SELECT * FROM payments WHERE invoice_id = ? ORDER BY date", id);
  const open = inv.status === "unpaid" || inv.status === "partial";
  const wa = open ? waLink(inv.student_phone, fillTemplate(s.wa_reminder, { الطالب: inv.student_name, الشهر: monthLabel(inv.period), المبلغ: moneyC(inv.balance, inv.currency) })) : null;

  return (
    <div>
      <div className="no-print mb-5 flex flex-wrap items-center justify-between gap-3">
        <Link href="/invoices" className="link text-sm">→ العودة للفواتير</Link>
        <div className="flex flex-wrap gap-2">
          {wa && <a href={wa} target="_blank" className="btn-ghost text-emerald-700">{I.whatsapp} تذكير واتساب</a>}
          {open && <Link href={`/payments?new=1&invoice=${id}`} className="btn-gold">تسجيل دفعة</Link>}
          <PrintButton />
        </div>
      </div>
      <Flash msg={sp.ok} />

      <article className="print-area card mx-auto max-w-3xl p-8 sm:p-10">
        <DocHeader s={s} title="فاتورة" number={inv.number} />
        <div className="mt-6 grid gap-6 sm:grid-cols-2 text-sm">
          <div>
            <p className="mb-1 text-xs font-semibold text-stone-500">فاتورة إلى</p>
            <p className="text-lg font-bold">{inv.student_name}</p>
            {st.guardian_name && <p className="text-stone-600">ولي الأمر: {st.guardian_name}</p>}
            {inv.student_phone && <p className="text-stone-600" dir="ltr" style={{ textAlign: "right" }}>{inv.student_phone}</p>}
            {st.country && <p className="text-stone-600">{st.country}</p>}
          </div>
          <dl className="space-y-1.5 sm:text-left">
            <div><dt className="inline text-stone-500">تاريخ الإصدار: </dt><dd className="inline font-medium">{dateLabel(inv.issue_date)}</dd></div>
            <div><dt className="inline text-stone-500">تاريخ الاستحقاق: </dt><dd className="inline font-medium">{dateLabel(inv.due_date)}</dd></div>
            <div><dt className="inline text-stone-500">عن شهر: </dt><dd className="inline font-medium">{monthLabel(inv.period)}</dd></div>
            <div className="pt-1">{inv.overdue ? <Badge tone="red">متأخرة السداد</Badge> : <StatusBadge map={INVOICE_STATUS} value={inv.status} />}</div>
          </dl>
        </div>

        <table className="mt-8 w-full text-sm">
          <thead><tr className="bg-brand-800 text-white"><th className="rounded-r-lg px-4 py-2.5 text-right">البيان</th><th className="px-4 py-2.5 text-right">البرنامج</th><th className="rounded-l-lg px-4 py-2.5 text-left">المبلغ</th></tr></thead>
          <tbody>
            <tr className="border-b border-stone-200">
              <td className="px-4 py-3">{inv.description ?? "رسوم"}{st.teacher && <div className="text-xs text-stone-500">مع {st.teacher}</div>}</td>
              <td className="px-4 py-3">{st.program ?? "—"}</td>
              <td className="px-4 py-3 text-left tabular-nums">{moneyC(inv.amount, inv.currency)}</td>
            </tr>
          </tbody>
        </table>
        <div className="mt-4 mr-auto w-full max-w-xs space-y-2 text-sm">
          {inv.discount > 0 && <div className="flex justify-between"><span className="text-stone-500">الخصم</span><span className="tabular-nums">− {moneyC(inv.discount, inv.currency)}</span></div>}
          <div className="flex justify-between border-t border-stone-200 pt-2 font-bold"><span>الإجمالي</span><span className="tabular-nums">{moneyC(inv.net, inv.currency)}</span></div>
          <div className="flex justify-between text-brand-700"><span>المدفوع</span><span className="tabular-nums">{moneyC(inv.paid, inv.currency)}</span></div>
          <div className="flex justify-between rounded-lg bg-brand-50 px-3 py-2 text-base font-bold text-brand-900"><span>المتبقي</span><span className="tabular-nums">{moneyC(inv.status === "cancelled" ? 0 : inv.balance, inv.currency)}</span></div>
        </div>

        {pays.length > 0 && (
          <div className="mt-8">
            <p className="mb-2 text-sm font-bold text-brand-900">سجل السداد</p>
            <table className="w-full text-sm">
              <tbody>{pays.map((p) => (
                <tr key={p.id} className="border-b border-stone-100">
                  <td className="py-2"><Link href={`/payments/view?id=${p.id}`} className="hover:underline" dir="ltr">{p.receipt_no}</Link></td>
                  <td className="py-2">{dateLabel(p.date)}</td><td className="py-2">{p.method}</td>
                  <td className="py-2 text-left tabular-nums">{moneyC(p.amount, inv.currency)}</td>
                </tr>))}</tbody>
            </table>
          </div>
        )}
        {inv.notes && <p className="mt-6 text-sm text-stone-600">ملاحظات: {inv.notes}</p>}
        <p className="mt-10 border-t border-stone-200 pt-4 text-center font-display text-base text-brand-800">{s.invoice_footer}</p>
      </article>

      <div className="no-print mx-auto mt-6 flex max-w-3xl flex-wrap gap-2">
        {inv.status === "cancelled" ? (
          <form action={restoreInvoice.bind(null, id)}><button className="btn-ghost btn-sm">إعادة تفعيل الفاتورة</button></form>
        ) : (
          <form action={cancelInvoice.bind(null, id)}><ConfirmButton message="إلغاء هذه الفاتورة؟" className="btn-ghost btn-sm">إلغاء الفاتورة</ConfirmButton></form>
        )}
        <form action={deleteInvoice.bind(null, id)}><ConfirmButton message="حذف الفاتورة نهائياً؟ ستبقى دفعاتها مسجلة بدون فاتورة.">حذف</ConfirmButton></form>
      </div>
    </div>
  );
}
