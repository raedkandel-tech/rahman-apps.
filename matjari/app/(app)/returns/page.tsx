"use client";
import { useSP } from "@/lib/page";
import Link from "next/link";
import { all, get, getStore } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { ExcelBar } from "@/components/ExcelTools";
import { loadSale } from "@/lib/sale";
import { Badge, Empty, Flash, PageHeader, Section, TableWrap } from "@/components/ui";
import { ConfirmButton, SubmitButton } from "@/components/client";
import { dateTimeLabel, money, variantLabel } from "@/lib/utils";
import { refundExchangeAction, returnAction } from "./actions";

const METHOD: Record<string, { label: string; tone: "green" | "amber" | "blue" }> = {
  cash: { label: "نقداً", tone: "green" }, account: { label: "خصم من الحساب", tone: "amber" }, exchange: { label: "استبدال", tone: "blue" },
};

export default function ReturnsPage() {
  const searchParams = useSP() as { sale?: string; ok?: string; err?: string };
  const u = requireUser("returns");
  const sp = searchParams;
  const st = getStore(u.store_id);
  const M = (n: number) => money(n, st.currency_symbol, st.decimals);
  const q = (sp.sale ?? "").trim();
  let found: ReturnType<typeof loadSale> = null;
  if (q) {
    const num = /^\d+$/.test(q) ? `S-${q.padStart(6, "0")}` : q.toUpperCase();
    const row = get<{ id: number }>("SELECT id FROM sales WHERE store_id = ? AND number = ?", u.store_id, num);
    if (row) found = loadSale(u.store_id, row.id);
  }
  const open = all<{ id: number; number: string; date: string; total: number; sale_no: string; customer: string | null }>(
    `SELECT r.id, r.number, r.date, r.total, s.number AS sale_no, c.name AS customer FROM returns r JOIN sales s ON s.id = r.sale_id LEFT JOIN customers c ON c.id = s.customer_id
      WHERE r.store_id = ? AND r.refund_method = 'exchange' AND r.used_in_sale_id IS NULL ORDER BY r.id DESC`, u.store_id);
  const list = all<{ id: number; number: string; date: string; total: number; refund_method: string; sale_id: number; sale_no: string; customer: string | null; user: string; items: string }>(
    `SELECT r.id, r.number, r.date, r.total, r.refund_method, s.id AS sale_id, s.number AS sale_no, c.name AS customer, us.name AS user,
            (SELECT GROUP_CONCAT(si.name || ' ×' || ri.qty, '، ') FROM return_items ri JOIN sale_items si ON si.id = ri.sale_item_id WHERE ri.return_id = r.id) AS items
       FROM returns r JOIN sales s ON s.id = r.sale_id LEFT JOIN customers c ON c.id = s.customer_id LEFT JOIN users us ON us.id = r.user_id
      WHERE r.store_id = ? ORDER BY r.id DESC LIMIT 200`, u.store_id);

  return (
    <>
      <PageHeader title="المرتجعات والاستبدال" subtitle="أرجِع قطعة من فاتورة سابقة: نقداً، أو خصماً من حساب الزبون، أو استبدالها بقطعة أخرى" actions={<ExcelBar ids={["returns"]} />} />
      <Flash msg={sp.ok} />
      {sp.err && <div className="mb-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{sp.err}</div>}
      <form className="card mb-5 flex flex-wrap items-end gap-3 p-4">
        <div className="min-w-60 flex-1">
          <label className="label">رقم فاتورة البيع</label>
          <input name="sale" defaultValue={q} placeholder="مثال: S-000123 أو 123" className="input text-lg" autoFocus dir="ltr" />
        </div>
        <button className="btn-primary">بحث</button>
      </form>
      {q && !found && <div className="mb-5 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">لم يتم العثور على الفاتورة «{q}». ابحث عنها في <Link className="link" href={`/sales?q=${encodeURIComponent(q)}`}>فواتير البيع</Link>.</div>}
      {found && (
        <Section className="mb-6" title={<>فاتورة {found.sale.number} — {dateTimeLabel(found.sale.date)} {found.sale.customer_name && <span className="font-normal text-stone-500">· {found.sale.customer_name}</span>}</>}
          actions={<Link className="link text-sm" href={`/sales/view?id=${found.sale.id}`}>عرض الفاتورة</Link>}>
          <form action={returnAction.bind(null, found.sale.id, found.sale.number)} className="p-5">
            {found.sale.discount > 0 && <p className="mb-3 rounded-lg bg-stone-50 px-3 py-2 text-xs text-stone-600">على الفاتورة خصم {M(found.sale.discount)}، يُوزَّع تلقائياً على القطع المرتجعة.</p>}
            <TableWrap>
              <table className="table">
                <thead><tr><th>الصنف</th><th>المقاس/اللون</th><th>السعر</th><th>المباع</th><th>أُرجع سابقاً</th><th>الكمية المرتجعة الآن</th></tr></thead>
                <tbody>{found.items.map((i) => {
                  const left = i.qty - i.returned_qty;
                  return (
                    <tr key={i.id}>
                      <td className="font-semibold">{i.name}</td><td>{variantLabel(i.size, i.color) || "—"}</td><td>{M(i.price)}</td><td>{i.qty}</td><td>{i.returned_qty || "—"}</td>
                      <td>{left > 0 ? <input type="number" name={`q_${i.id}`} min={0} max={left} defaultValue={found.items.length === 1 ? 1 : 0} className="input w-24" /> : <Badge>مرتجع بالكامل</Badge>}</td>
                    </tr>
                  );
                })}</tbody>
              </table>
            </TableWrap>
            <div className="mt-5 grid gap-4 md:grid-cols-[1fr_1fr]">
              <fieldset>
                <legend className="label">طريقة الإرجاع</legend>
                <div className="grid gap-2">
                  <Opt v="exchange" t="استبدال بقطعة أخرى" d="تُحفظ القيمة رصيداً ويفتح الكاشير لتختار القطعة الجديدة (الفرق يُدفع أو يُعاد)" checked />
                  <Opt v="cash" t="إعادة المبلغ نقداً" d="يُسحب المبلغ من درج الوردية الحالية" />
                  {found.sale.customer_id && <Opt v="account" t="خصم من حساب الزبون" d={`يُنقص دين ${found.sale.customer_name}`} />}
                </div>
              </fieldset>
              <div>
                <label className="label">سبب الإرجاع / ملاحظة</label>
                <textarea name="notes" rows={3} className="input" placeholder="مثال: المقاس صغير" />
                <SubmitButton className="btn-gold mt-3 w-full py-3">تنفيذ المرتجع</SubmitButton>
              </div>
            </div>
          </form>
        </Section>
      )}
      {open.length > 0 && (
        <Section className="mb-6" title={`أرصدة استبدال لم تُستخدم (${open.length})`}>
          <table className="table">
            <thead><tr><th>المرتجع</th><th>من فاتورة</th><th>الزبون</th><th>القيمة</th><th></th></tr></thead>
            <tbody>{open.map((r) => (
              <tr key={r.id}>
                <td>{r.number}<span className="block text-xs text-stone-400">{dateTimeLabel(r.date)}</span></td><td>{r.sale_no}</td><td>{r.customer ?? "—"}</td><td className="font-semibold">{M(r.total)}</td>
                <td className="flex flex-wrap gap-2">
                  <Link href={`/pos?exchange=${r.id}`} className="btn-primary btn-sm">استبدال الآن</Link>
                  <form action={refundExchangeAction.bind(null, r.id)}><ConfirmButton className="btn-ghost btn-sm" message="إعادة قيمة الرصيد نقداً للزبون؟">إرجاع نقداً</ConfirmButton></form>
                </td>
              </tr>
            ))}</tbody>
          </table>
        </Section>
      )}
      <Section title="سجل المرتجعات">
        {list.length === 0 ? <Empty>لا توجد مرتجعات بعد</Empty> : (
          <TableWrap>
            <table className="table">
              <thead><tr><th>الرقم</th><th>التاريخ</th><th>الفاتورة</th><th>القطع</th><th>القيمة</th><th>الطريقة</th><th>الموظف</th></tr></thead>
              <tbody>{list.map((r) => (
                <tr key={r.id}>
                  <td className="font-semibold">{r.number}</td><td className="whitespace-nowrap text-stone-500">{dateTimeLabel(r.date)}</td>
                  <td><Link className="link" href={`/sales/view?id=${r.sale_id}`}>{r.sale_no}</Link>{r.customer && <span className="block text-xs text-stone-500">{r.customer}</span>}</td>
                  <td className="max-w-xs text-xs">{r.items}</td><td className="font-semibold tabular-nums">{M(r.total)}</td>
                  <td><Badge tone={METHOD[r.refund_method]?.tone}>{METHOD[r.refund_method]?.label}</Badge></td><td className="text-stone-500">{r.user}</td>
                </tr>
              ))}</tbody>
            </table>
          </TableWrap>
        )}
      </Section>
    </>
  );
}

function Opt({ v, t, d, checked }: { v: string; t: string; d: string; checked?: boolean }) {
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-stone-200 p-3 has-[:checked]:border-brand-500 has-[:checked]:bg-brand-50">
      <input type="radio" name="method" value={v} defaultChecked={checked} className="mt-1" />
      <span><b className="text-sm">{t}</b><span className="block text-xs text-stone-500">{d}</span></span>
    </label>
  );
}
