"use client";
import { useSP, usePageParams } from "@/lib/page";
import Link from "next/link";
import { notFound } from "@/lib/nav";
import { get, getSettings } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { moneyC, dateLabel, monthLabel, waLink } from "@/lib/utils";
import { Flash } from "@/components/ui";
import { ConfirmButton, PrintButton } from "@/components/client";
import DocHeader from "@/components/DocHeader";
import { I } from "@/components/icons";
import { deletePayment } from "../actions";

export default function Receipt() {
  const searchParams = useSP() as { ok?: string };
  const params = usePageParams();
  requireUser("finance");
  const id = Number((params).id);
  const sp = searchParams;
  const s = getSettings();
  const p = get<{ receipt_no: string; amount: number; currency: string; method: string; reference: string | null; date: string; notes: string | null; student: string; phone: string | null; student_id: number; invoice_id: number | null; invoice_number: string | null; period: string | null; by: string | null }>(
    `SELECT p.*, s.name AS student, s.phone, i.number AS invoice_number, i.period, u.name AS by FROM payments p JOIN students s ON s.id = p.student_id
       LEFT JOIN invoices i ON i.id = p.invoice_id LEFT JOIN users u ON u.id = p.created_by WHERE p.id = ?`, id);
  if (!p) notFound();
  const msg = `السلام عليكم، تم استلام مبلغ ${moneyC(p.amount, p.currency)} من الطالب/ة ${p.student}${p.period ? ` عن ${monthLabel(p.period)}` : ""}. رقم السند ${p.receipt_no}. جزاكم الله خيراً — ${s.academy_name}`;
  const wa = waLink(p.phone, msg);
  return (
    <div>
      <div className="no-print mb-5 flex flex-wrap items-center justify-between gap-3">
        <Link href="/payments" className="link text-sm">→ العودة للمقبوضات</Link>
        <div className="flex gap-2">{wa && <a href={wa} target="_blank" className="btn-ghost text-emerald-700">{I.whatsapp} إرسال للطالب</a>}<PrintButton /></div>
      </div>
      <Flash msg={sp.ok} />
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
