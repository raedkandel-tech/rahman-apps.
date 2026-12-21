"use client";
import { useSP, usePageParams } from "@/lib/page";
import Link from "next/link";
import { notFound } from "@/lib/nav";
import { requireUser } from "@/lib/auth";
import { getStore, customerBalance } from "@/lib/db";
import { loadSale } from "@/lib/sale";
import { dateTimeLabel, fmt, variantLabel } from "@/lib/utils";
import AutoPrint from "@/components/AutoPrint";
import { PrintButton } from "@/components/client";


export default function Receipt() {
  const searchParams = useSP() as { auto?: string; back?: string };
  const params = usePageParams();
  const u = requireUser("sales");
  const { id } = params;
  const sp = searchParams;
  const data = loadSale(u.store_id, Number(id));
  if (!data) notFound();
  const { sale: s, items } = data;
  const st = getStore(u.store_id);
  const back = sp.back === "pos" ? "/pos" : `/sales/view?id=${s.id}`;
  const bal = s.customer_id ? customerBalance(s.customer_id) : 0;
  const n = (v: number) => fmt(v, st.decimals);
  const pieces = items.reduce((a, i) => a + i.qty, 0);

  return (
    <div className="min-h-screen bg-stone-100 py-6 print:bg-white print:py-0">
      {sp.auto && <AutoPrint back={back} />}
      <div className="no-print mx-auto mb-4 flex max-w-[80mm] flex-wrap justify-center gap-2">
        <PrintButton label="طباعة الإيصال" />
        <Link href="/pos" className="btn-gold">بيع جديد</Link>
        <Link href={`/sales/view?id=${s.id}`} className="btn-ghost">تفاصيل الفاتورة</Link>
      </div>
      {s.change_given > 0 && (
        <div className="no-print mx-auto mb-4 max-w-[80mm] rounded-xl bg-emerald-600 px-4 py-3 text-center text-white">
          <p className="text-sm">الباقي للزبون</p>
          <p className="text-3xl font-extrabold">{n(s.change_given)} {st.currency_symbol}</p>
        </div>
      )}
      <div className="receipt-page receipt-80 mx-auto w-[80mm] bg-white p-4 text-[12px] leading-relaxed text-black shadow">
        <div className="text-center">
          <p className="text-base font-extrabold">{st.name}</p>
          {st.activity && <p className="text-[11px]">{st.activity}</p>}
          {(st.phone || st.address) && <p className="text-[11px]">{[st.address, st.phone].filter(Boolean).join(" — ")}</p>}
        </div>
        <div className="my-2 border-t border-dashed border-black" />
        <div className="flex justify-between"><span>فاتورة: <b>{s.number}</b></span><span dir="ltr">{dateTimeLabel(s.date)}</span></div>
        <div className="flex justify-between"><span>الكاشير: {s.user_name}</span>{s.customer_name && <span>الزبون: {s.customer_name}</span>}</div>
        <div className="my-2 border-t border-dashed border-black" />
        <table className="w-full">
          <thead><tr className="border-b border-black text-[11px]"><th className="text-right">الصنف</th><th className="w-8 text-center">ك</th><th className="text-left">المبلغ</th></tr></thead>
          <tbody>
            {items.map((i) => (
              <tr key={i.id} className="align-top">
                <td className="py-0.5">{i.name}{variantLabel(i.size, i.color) && <span className="block text-[10px]">{variantLabel(i.size, i.color)} × {n(i.price)}</span>}</td>
                <td className="text-center">{i.qty}</td>
                <td className="text-left">{n(i.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="my-2 border-t border-dashed border-black" />
        <Row l={`المجموع (${pieces} قطعة)`} v={n(s.subtotal)} />
        {s.discount > 0 && <Row l="الخصم" v={`- ${n(s.discount)}`} />}
        <Row l="الإجمالي" v={`${n(s.total)} ${st.currency_symbol}`} big />
        {s.exchange_credit > 0 && <Row l="رصيد استبدال" v={n(s.exchange_credit)} />}
        {s.paid_other > 0 && <Row l="شام كاش / بطاقة" v={n(s.paid_other)} />}
        {s.paid_cash + s.change_given > 0 && <Row l="نقداً (المستلم)" v={n(s.paid_cash + s.change_given)} />}
        {s.change_given > 0 && <Row l="الباقي" v={n(s.change_given)} />}
        {s.on_account > 0 && <Row l="على الحساب (دين)" v={n(s.on_account)} />}
        {s.customer_id && bal > 0 && <Row l="إجمالي رصيدك المستحق" v={n(bal)} />}
        {s.notes && <p className="mt-1 text-[11px]">ملاحظة: {s.notes}</p>}
        <div className="my-2 border-t border-dashed border-black" />
        {st.receipt_footer && <p className="text-center text-[11px] whitespace-pre-line">{st.receipt_footer}</p>}
      </div>
    </div>
  );
}
function Row({ l, v, big }: { l: string; v: string; big?: boolean }) {
  return <div className={`flex justify-between ${big ? "text-[14px] font-extrabold" : ""}`}><span>{l}</span><span>{v}</span></div>;
}
