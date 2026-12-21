"use client";
import { useSP } from "@/lib/page";
import { ExcelButton } from "@/components/FileButtons";
import Link from "next/link";
import { getStore } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { byCashier, byCategory, daily, expensesByCat, slowMovers, stockValue, summary, topProducts, topVariants } from "@/lib/reports";
import { Empty, PageHeader, Section, Stat, TableWrap } from "@/components/ui";
import { PrintButton } from "@/components/client";
import { addDays, dateLabel, dayName, money, monthLabel, shiftMonth, thisMonth, today, variantLabel } from "@/lib/utils";
import { I } from "@/components/icons";

export default function ReportsPage() {
  const searchParams = useSP() as { from?: string; to?: string };
  const u = requireUser("reports");
  const sp = searchParams;
  const st = getStore(u.store_id);
  const M = (n: number) => money(n, st.currency_symbol, st.decimals);
  const from = sp.from || `${thisMonth()}-01`;
  const to = sp.to || today();
  const s = summary(u.store_id, from, to);
  const days = daily(u.store_id, from, to, (new Date(to).getTime() - new Date(from).getTime()) / 864e5 > 62 ? "month" : "day");
  const top = topProducts(u.store_id, from, to);
  const topV = topVariants(u.store_id, from, to);
  const cats = byCategory(u.store_id, from, to);
  const slow = slowMovers(u.store_id, from, to);
  const cashiers = byCashier(u.store_id, from, to);
  const exp = expensesByCat(u.store_id, from, to);
  const stock = stockValue(u.store_id);
  const margin = s.netSales > 0 ? Math.round((s.gross / s.netSales) * 100) : 0;
  const pm = shiftMonth(thisMonth(), -1);
  const quick: [string, string, string][] = [
    ["اليوم", today(), today()], ["أمس", addDays(today(), -1), addDays(today(), -1)], ["آخر 7 أيام", addDays(today(), -6), today()],
    ["هذا الشهر", `${thisMonth()}-01`, today()], ["الشهر الماضي", `${pm}-01`, addDays(`${thisMonth()}-01`, -1)], ["هذه السنة", `${today().slice(0, 4)}-01-01`, today()],
  ];
  const maxDay = Math.max(1, ...days.map((d) => d.sales));

  return (
    <>
      <PageHeader title="التقارير والأرباح" subtitle={`من ${dateLabel(from)} إلى ${dateLabel(to)}`}
        actions={<><ExcelButton q={`type=report&from=${from}&to=${to}`} className="btn-ghost" label="تصدير Excel" /><PrintButton /></>} />
      <div className="card mb-5 flex flex-wrap items-end gap-3 p-4 no-print">
        <form className="flex flex-wrap items-end gap-3">
          <div><label className="label">من</label><input type="date" name="from" defaultValue={from} className="input" /></div>
          <div><label className="label">إلى</label><input type="date" name="to" defaultValue={to} className="input" /></div>
          <button className="btn-primary">عرض</button>
        </form>
        <div className="flex flex-wrap gap-1.5">{quick.map(([l, f, t]) => (
          <Link key={l} href={`/reports?from=${f}&to=${t}`} className={`rounded-full px-3 py-1.5 text-xs font-semibold ${f === from && t === to ? "bg-brand-700 text-white" : "bg-stone-100 text-stone-600 hover:bg-stone-200"}`}>{l}</Link>
        ))}</div>
      </div>

      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="صافي المبيعات" value={M(s.netSales)} hint={`${s.count} فاتورة · ${s.pieces} قطعة`} tone="gold" />
        <Stat label="تكلفة البضاعة المباعة" value={M(s.cogs)} hint={`مرتجعات ${M(s.returns)}`} />
        <Stat label="مجمل الربح" value={M(s.gross)} hint={`هامش ${margin}٪`} tone="blue" />
        <Stat label="صافي الربح (بعد المصاريف)" value={M(s.net)} hint={`المصاريف ${M(s.expenses)}`} tone={s.net >= 0 ? "brand" : "red"} />
      </div>

      <div className="mb-5 grid gap-5 lg:grid-cols-3">
        <Section title="ملخص الأرباح والخسائر" className="lg:col-span-1">
          <div className="divide-y divide-stone-100 text-sm">
            {([["إجمالي المبيعات", s.sales], ["(−) المرتجعات", -s.returns], ["= صافي المبيعات", s.netSales, 1], ["(−) تكلفة البضاعة", -s.cogs], ["= مجمل الربح", s.gross, 1], ["(−) المصاريف", -s.expenses], ["= صافي الربح", s.net, 2]] as [string, number, number?][]).map(([l, v, b]) => (
              <div key={l} className={`flex justify-between px-5 py-2.5 ${b === 2 ? "bg-brand-900 font-bold text-white" : b ? "bg-stone-50 font-semibold" : ""}`}><span>{l}</span><span className="tabular-nums">{M(l.startsWith("(−)") ? Math.abs(v) : v)}</span></div>
            ))}
          </div>
          {s.discount > 0 && <p className="px-5 py-2 text-xs text-stone-500">الخصومات الممنوحة: {M(s.discount)}</p>}
        </Section>
        <Section title="طرق الدفع">
          <div className="divide-y divide-stone-100 text-sm">
            {([["نقداً", s.cash], ["شام كاش / بطاقة", s.other], ["بالدين (على الحساب)", s.debt], ["رصيد استبدال", s.exchange]] as [string, number][]).map(([l, v]) => (
              <div key={l} className="px-5 py-2.5"><div className="flex justify-between"><span>{l}</span><b>{M(v)}</b></div>
                <div className="mt-1 h-1.5 rounded bg-stone-100"><div className="h-1.5 rounded bg-brand-500" style={{ width: `${s.sales ? (v / s.sales) * 100 : 0}%` }} /></div></div>
            ))}
          </div>
        </Section>
        <Section title="المخزون والمصاريف">
          <div className="divide-y divide-stone-100 text-sm">
            <div className="flex justify-between px-5 py-2.5"><span>قطع في المحل</span><b>{stock.pieces.toLocaleString("en-US")}</b></div>
            <div className="flex justify-between px-5 py-2.5"><span>قيمة المخزون بالتكلفة</span><b>{M(stock.cost)}</b></div>
            <div className="flex justify-between px-5 py-2.5"><span>قيمته بسعر البيع</span><b>{M(stock.retail)}</b></div>
            {exp.map((e) => <div key={e.category} className="flex justify-between px-5 py-2 text-stone-600"><span>مصروف: {e.category}</span><span>{M(e.v)}</span></div>)}
          </div>
        </Section>
      </div>

      <Section title={days.length && days[0].day.length === 7 ? "الأرباح الشهرية" : "الأرباح اليومية"} className="mb-5">
        {days.length === 0 ? <Empty>لا توجد حركة في هذه الفترة</Empty> : (
          <TableWrap><table className="table">
            <thead><tr><th>{days[0].day.length === 7 ? "الشهر" : "اليوم"}</th><th>الفواتير</th><th>المبيعات</th><th className="w-40"></th><th>المرتجعات</th><th>التكلفة</th><th>المصاريف</th><th>الربح</th></tr></thead>
            <tbody>{days.map((d) => (
              <tr key={d.day}>
                <td className="whitespace-nowrap">{d.day.length === 7 ? monthLabel(d.day) : <>{dayName(d.day)} <span className="text-stone-500">{dateLabel(d.day)}</span></>}</td>
                <td>{d.count}</td><td className="font-semibold tabular-nums">{M(d.sales)}</td>
                <td><div className="h-2 rounded bg-stone-100"><div className="h-2 rounded bg-gold-400" style={{ width: `${(d.sales / maxDay) * 100}%` }} /></div></td>
                <td className="tabular-nums text-red-600">{d.returns ? M(d.returns) : ""}</td><td className="tabular-nums text-stone-500">{M(d.cogs)}</td>
                <td className="tabular-nums text-stone-500">{d.expenses ? M(d.expenses) : ""}</td>
                <td className={`font-bold tabular-nums ${d.profit < 0 ? "text-red-600" : "text-emerald-700"}`}>{M(d.profit)}</td>
              </tr>
            ))}</tbody>
          </table></TableWrap>
        )}
      </Section>

      <div className="mb-5 grid gap-5 lg:grid-cols-2">
        <Section title="🏆 الأكثر مبيعاً">
          {top.length === 0 ? <Empty>لا مبيعات</Empty> : (
            <table className="table"><thead><tr><th>#</th><th>الصنف</th><th>القطع</th><th>المبيعات</th><th>الربح</th></tr></thead>
              <tbody>{top.map((t, i) => (
                <tr key={t.name}><td>{i + 1}</td><td>{t.product_id ? <Link className="link" href={`/products/view?id=${t.product_id}`}>{t.name}</Link> : t.name}</td><td className="font-bold">{t.qty}</td><td>{M(t.revenue)}</td><td className="text-emerald-700">{M(t.profit)}</td></tr>
              ))}</tbody></table>
          )}
        </Section>
        <Section title="المقاسات والألوان الأكثر طلباً">
          {topV.length === 0 ? <Empty>لا مبيعات</Empty> : (
            <table className="table"><thead><tr><th>الصنف</th><th>المقاس / اللون</th><th>القطع</th></tr></thead>
              <tbody>{topV.map((t, i) => <tr key={i}><td>{t.name}</td><td>{variantLabel(t.size, t.color) || "—"}</td><td className="font-bold">{t.qty}</td></tr>)}</tbody></table>
          )}
        </Section>
        <Section title="المبيعات حسب القسم">
          {cats.length === 0 ? <Empty>لا مبيعات</Empty> : (
            <table className="table"><thead><tr><th>القسم</th><th>القطع</th><th>المبيعات</th><th>الربح</th></tr></thead>
              <tbody>{cats.map((c) => <tr key={c.category}><td>{c.category}</td><td>{c.qty}</td><td>{M(c.revenue)}</td><td className="text-emerald-700">{M(c.profit)}</td></tr>)}</tbody></table>
          )}
        </Section>
        <Section title="🐢 أصناف راكدة (لم يُبع منها شيء في الفترة)">
          {slow.length === 0 ? <Empty>كل الأصناف تحركت 👍</Empty> : (
            <table className="table"><thead><tr><th>الصنف</th><th>الكمية</th><th>قيمتها</th><th>آخر بيع</th></tr></thead>
              <tbody>{slow.map((p) => <tr key={p.id}><td><Link className="link" href={`/products/view?id=${p.id}`}>{p.name}</Link></td><td>{p.qty}</td><td>{M(p.value)}</td><td className="text-stone-500">{p.last_sale ? dateLabel(p.last_sale) : "لم يُبع أبداً"}</td></tr>)}</tbody></table>
          )}
        </Section>
      </div>
      {cashiers.length > 0 && (
        <Section title="المبيعات حسب الموظف">
          <table className="table"><thead><tr><th>الموظف</th><th>الفواتير</th><th>المبيعات</th><th>الخصومات</th></tr></thead>
            <tbody>{cashiers.map((c) => <tr key={c.name}><td>{c.name}</td><td>{c.n}</td><td>{M(c.total)}</td><td>{M(c.discount)}</td></tr>)}</tbody></table>
        </Section>
      )}
    </>
  );
}
