"use client";
import { useSP, usePageParams } from "@/lib/page";
import Link from "next/link";
import { notFound } from "@/lib/nav";
import { getStore } from "@/lib/db";
import { can, requireUser } from "@/lib/auth";
import { loadSale } from "@/lib/sale";
import { Badge, PageHeader, Section, TableWrap } from "@/components/ui";
import { ConfirmButton, PrintButton } from "@/components/client";
import { dateTimeLabel, money, variantLabel, waLink } from "@/lib/utils";
import { deleteSaleAction } from "../actions";
import { I } from "@/components/icons";
import Logo from "@/components/Logo";

const METHOD: Record<string, string> = { cash: "نقداً", account: "على حساب الزبون", exchange: "استبدال" };

export default function SalePage() {
  const searchParams = useSP() as { err?: string };
  const params = usePageParams();
  const u = requireUser("sales");
  const { id } = params;
  const sp = searchParams;
  const data = loadSale(u.store_id, Number(id));
  if (!data) notFound();
  const { sale: s, items, returns } = data;
  const st = getStore(u.store_id);
  const M = (n: number) => money(n, st.currency_symbol, st.decimals);
  const seeCost = can(u, "see_cost");
  const canReturn = items.some((i) => i.qty > i.returned_qty);
  const wa = waLink(s.customer_phone, `مرحباً ${s.customer_name ?? ""}، شكراً لشرائك من ${st.name} 🌸\nفاتورة ${s.number} بتاريخ ${dateTimeLabel(s.date)}\nالإجمالي: ${M(s.total)}${s.on_account > 0 ? `\nالمتبقي على الحساب: ${M(s.on_account)}` : ""}`);

  return (
    <>
      <PageHeader title={`فاتورة بيع ${s.number}`} subtitle={dateTimeLabel(s.date)}
        actions={<>
          <Link href={`/receipt/view?id=${s.id}`} className="btn-gold">{I.pos} إيصال حراري 80مم</Link>
          <PrintButton label="طباعة A4" />
          {wa && <a href={wa} target="_blank" className="btn-ghost">{I.whatsapp} واتساب</a>}
          {canReturn && <Link href={`/returns?sale=${s.number}`} className="btn-ghost">{I.undo} مرتجع / استبدال</Link>}
        </>} />
      {sp.err && <div className="mb-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700 no-print">{sp.err}</div>}
      <div className="card print-area p-6 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-stone-200 pb-5">
          <div className="flex items-center gap-3">
            <Logo size={52} />
            <div><p className="text-xl font-extrabold text-brand-900">{st.name}</p><p className="text-sm text-stone-500">{[st.activity, st.address, st.phone].filter(Boolean).join(" · ")}</p></div>
          </div>
          <div className="text-left text-sm">
            <p className="text-lg font-bold text-brand-800">فاتورة مبيعات</p>
            <p>رقم: <b>{s.number}</b></p><p>{dateTimeLabel(s.date)}</p>
          </div>
        </div>
        <div className="grid gap-3 py-4 text-sm sm:grid-cols-3">
          <p><span className="text-stone-500">الزبون: </span>{s.customer_id ? <Link className="link" href={`/customers/view?id=${s.customer_id}`}>{s.customer_name}</Link> : "زبون نقدي"}</p>
          <p><span className="text-stone-500">الهاتف: </span><span dir="ltr">{s.customer_phone ?? "—"}</span></p>
          <p><span className="text-stone-500">الكاشير: </span>{s.user_name}</p>
        </div>
        <TableWrap>
          <table className="table">
            <thead><tr><th>#</th><th>الصنف</th><th>المقاس / اللون</th><th>الكمية</th><th>السعر</th><th>المجموع</th>{seeCost && <th className="no-print">الربح</th>}</tr></thead>
            <tbody>
              {items.map((i, k) => (
                <tr key={i.id}>
                  <td>{k + 1}</td>
                  <td className="font-semibold">{i.name}{i.returned_qty > 0 && <span className="mr-2"><Badge tone="red">مرتجع {i.returned_qty}</Badge></span>}</td>
                  <td>{variantLabel(i.size, i.color) || "—"}</td>
                  <td className="tabular-nums">{i.qty}</td>
                  <td className="tabular-nums">{M(i.price)}</td>
                  <td className="font-semibold tabular-nums">{M(i.total)}</td>
                  {seeCost && <td className="text-emerald-700 tabular-nums no-print">{M(i.total - i.cost * i.qty)}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
        <div className="mt-5 flex flex-wrap justify-between gap-6">
          <div className="text-sm text-stone-600">
            {s.notes && <p>ملاحظة: {s.notes}</p>}
            {st.receipt_footer && <p className="mt-2 whitespace-pre-line text-stone-500">{st.receipt_footer}</p>}
          </div>
          <div className="w-full max-w-xs space-y-1.5 text-sm">
            <L l="المجموع" v={M(s.subtotal)} />
            {s.discount > 0 && <L l="الخصم" v={`− ${M(s.discount)}`} />}
            <div className="flex justify-between rounded-lg bg-brand-900 px-3 py-2 font-bold text-white"><span>الإجمالي</span><span>{M(s.total)}</span></div>
            {s.exchange_credit > 0 && <L l="رصيد استبدال" v={M(s.exchange_credit)} />}
            {s.paid_cash > 0 && <L l="مدفوع نقداً" v={M(s.paid_cash)} />}
            {s.paid_other > 0 && <L l="شام كاش / بطاقة" v={M(s.paid_other)} />}
            {s.on_account > 0 && <L l="على الحساب (دين)" v={M(s.on_account)} red />}
            {s.change_given > 0 && <L l="الباقي المُعاد" v={M(s.change_given)} />}
            {seeCost && <p className="no-print pt-2 text-xs text-stone-500">التكلفة {M(s.cost_total)} · ربح الفاتورة <b className="text-emerald-700">{M(s.total - s.cost_total)}</b></p>}
          </div>
        </div>
      </div>
      {returns.length > 0 && (
        <Section title="المرتجعات على هذه الفاتورة" className="mt-5 no-print">
          <table className="table">
            <thead><tr><th>الرقم</th><th>التاريخ</th><th>القيمة</th><th>طريقة الإرجاع</th></tr></thead>
            <tbody>{returns.map((r) => (
              <tr key={r.id}><td>{r.number}</td><td>{dateTimeLabel(r.date)}</td><td>{M(r.total)}</td>
                <td>{METHOD[r.refund_method]}{r.refund_method === "exchange" && (r.used_in_sale_id ? " (مستخدم)" : <Link className="link mr-2" href={`/pos?exchange=${r.id}`}>استخدم الرصيد الآن</Link>)}</td></tr>
            ))}</tbody>
          </table>
        </Section>
      )}
      {can(u, "delete_docs") && returns.length === 0 && (
        <form action={deleteSaleAction.bind(null, s.id)} className="mt-6 no-print">
          <ConfirmButton message="إلغاء الفاتورة نهائياً؟ ستُعاد الكميات للمخزون ويُلغى الدين والمبلغ النقدي.">إلغاء الفاتورة</ConfirmButton>
        </form>
      )}
    </>
  );
}
function L({ l, v, red }: { l: string; v: string; red?: boolean }) {
  return <div className={`flex justify-between ${red ? "font-semibold text-red-600" : ""}`}><span className="text-stone-500">{l}</span><span className="tabular-nums">{v}</span></div>;
}
