"use client";
import BackupReminder from "@/components/BackupReminder";
import { useSP } from "@/lib/page";
import Link from "next/link";
import { all, getStore } from "@/lib/db";
import { can, requireUser } from "@/lib/auth";
import { openShift, expectedCash } from "@/lib/ops";
import { daily, payables, receivables, stockValue, summary, topProducts } from "@/lib/reports";
import { Badge, Empty, Section, Stat } from "@/components/ui";
import { addDays, dateTimeLabel, dayName, money, thisMonth, today, variantLabel } from "@/lib/utils";
import { I } from "@/components/icons";
import { ExcelHub } from "@/components/ExcelTools";
import { Flash } from "@/components/ui";

export default function Dashboard() {
  const searchParams = useSP() as { denied?: string; ok?: string };
  const u = requireUser("dashboard");
  const sp = searchParams;
  const st = getStore(u.store_id);
  const M = (n: number) => money(n, st.currency_symbol, st.decimals);
  const boss = can(u, "reports");
  const t = summary(u.store_id, today(), today());
  const m = summary(u.store_id, `${thisMonth()}-01`, today());
  const shift = openShift(u.store_id);
  const week = daily(u.store_id, addDays(today(), -6), today());
  const days = Array.from({ length: 7 }, (_, i) => addDays(today(), i - 6)).map((d) => week.find((w) => w.day === d) ?? { day: d, sales: 0, profit: 0 });
  const maxS = Math.max(1, ...days.map((d) => d.sales));
  const low = all<{ pid: number; name: string; size: string | null; color: string | null; qty: number }>(
    `SELECT p.id AS pid, p.name, v.size, v.color, v.qty FROM variants v JOIN products p ON p.id = v.product_id
      WHERE v.store_id = ? AND v.active = 1 AND p.active = 1 AND v.qty <= COALESCE(p.min_qty, ?) ORDER BY v.qty, p.name LIMIT 12`, u.store_id, st.low_stock_default);
  const lowCount = all<{ c: number }>(`SELECT COUNT(*) AS c FROM variants v JOIN products p ON p.id = v.product_id WHERE v.store_id = ? AND v.active = 1 AND p.active = 1 AND v.qty <= COALESCE(p.min_qty, ?)`, u.store_id, st.low_stock_default)[0].c;
  const debtors = all<{ id: number; name: string; b: number }>(
    "SELECT c.id, c.name, SUM(e.debit - e.credit) AS b FROM customer_entries e JOIN customers c ON c.id = e.customer_id WHERE e.store_id = ? GROUP BY c.id HAVING b > 0 ORDER BY b DESC LIMIT 6", u.store_id);
  const recent = all<{ id: number; number: string; date: string; total: number; customer: string | null; on_account: number }>(
    "SELECT s.id, s.number, s.date, s.total, c.name AS customer, s.on_account FROM sales s LEFT JOIN customers c ON c.id = s.customer_id WHERE s.store_id = ? ORDER BY s.id DESC LIMIT 6", u.store_id);
  const top = topProducts(u.store_id, `${thisMonth()}-01`, today(), 5);
  const h = new Date().getHours();

  return (
    <>
      <BackupReminder />
      {sp.denied && <div className="mb-4 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">هذه الصفحة غير متاحة لصلاحياتك. تواصل مع صاحب المحل.</div>}
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-stone-500">{dayName(today())} {today().split("-").reverse().join("/")}</p>
          <h1 className="text-2xl font-bold text-brand-900">{h < 12 ? "صباح الخير" : "مساء الخير"}، {u.name} 👋</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/pos" className="btn-gold px-5 py-3 text-base">{I.pos} فتح الكاشير</Link>
          {can(u, "products_edit") && <Link href="/products/new" className="btn-ghost">{I.plus} صنف جديد</Link>}
          {can(u, "purchases") && <Link href="/purchases/new" className="btn-ghost">{I.cart} شراء بضاعة</Link>}
          {can(u, "expenses") && <Link href="/expenses" className="btn-ghost">{I.expense} مصروف</Link>}
        </div>
      </div>

      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="مبيعات اليوم" value={M(t.netSales)} hint={`${t.count} فاتورة · ${t.pieces} قطعة`} tone="gold" icon={I.pos} href="/sales" />
        {boss ? <Stat label="ربح اليوم" value={M(t.net)} hint={`مجمل ${M(t.gross)} − مصاريف ${M(t.expenses)}`} tone={t.net >= 0 ? "brand" : "red"} icon={I.chart} href="/reports" />
          : <Stat label="الدرج" value={shift ? M(expectedCash(shift.id)) : "مغلق"} icon={I.drawer} href="/shift" />}
        {boss ? <Stat label="ربح هذا الشهر" value={M(m.net)} hint={`مبيعات ${M(m.netSales)}`} tone="blue" icon={I.chart} href="/reports" />
          : <Stat label="مبيعات الشهر" value={M(m.netSales)} tone="blue" />}
        <Stat label="ديون على الزبائن" value={M(receivables(u.store_id))} tone="red" icon={I.book} href="/customers?f=debt" />
      </div>

      <Flash msg={sp.ok} />
      <ExcelHub />

      <div className="mb-5 grid gap-5 lg:grid-cols-3">
        <Section title="مبيعات آخر 7 أيام" className="lg:col-span-2">
          <div className="flex h-56 items-end gap-3 px-5 pt-6 pb-4">
            {days.map((d) => (
              <div key={d.day} className="flex flex-1 flex-col items-center gap-1.5">
                <span className="text-[11px] text-stone-500 tabular-nums">{d.sales ? Math.round(d.sales).toLocaleString("en-US") : ""}</span>
                <div className={`w-full rounded-t-lg ${d.day === today() ? "bg-gold-400" : "bg-brand-600"}`} style={{ height: `${Math.max(3, (d.sales / maxS) * 150)}px` }} />
                <span className="text-xs text-stone-600">{dayName(d.day)}</span>
              </div>
            ))}
          </div>
        </Section>
        <Section title="الصندوق" actions={<Link href="/shift" className="link text-sm">التفاصيل</Link>}>
          <div className="p-5 text-sm">
            {shift ? (
              <>
                <Badge tone="green">مفتوح منذ {shift.opened_at.slice(11, 16)}</Badge>
                <p className="mt-3 text-stone-500">النقد المتوقع في الدرج</p>
                <p className="text-3xl font-extrabold text-brand-900">{M(expectedCash(shift.id))}</p>
                <p className="mt-2 text-xs text-stone-500">فتحه: {shift.user_name}</p>
              </>
            ) : (
              <><Badge tone="gray">لا توجد وردية مفتوحة</Badge><p className="mt-3 text-stone-500">افتح الوردية من شاشة الكاشير لبدء البيع.</p></>
            )}
            {boss && (
              <div className="mt-4 space-y-1.5 border-t border-stone-100 pt-3">
                <div className="flex justify-between"><span className="text-stone-500">قيمة المخزون (تكلفة)</span><b>{M(stockValue(u.store_id).cost)}</b></div>
                <div className="flex justify-between"><span className="text-stone-500">مستحق للموردين</span><b className="text-red-600">{M(payables(u.store_id))}</b></div>
              </div>
            )}
          </div>
        </Section>
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <Section title={<>تنبيهات المخزون {lowCount > 0 && <Badge tone="red">{lowCount}</Badge>}</>} actions={<Link href="/products?f=low" className="link text-sm">الكل</Link>}>
          {low.length === 0 ? <Empty>كل الأصناف متوفرة ✓</Empty> : (
            <ul className="divide-y divide-stone-100 text-sm">{low.map((l, i) => (
              <li key={i}><Link href={`/products/view?id=${l.pid}`} className="flex items-center justify-between px-5 py-2 hover:bg-stone-50">
                <span>{l.name} <span className="text-xs text-stone-500">{variantLabel(l.size, l.color)}</span></span>
                {l.qty <= 0 ? <Badge tone="red">نفد</Badge> : <Badge tone="amber">باقي {l.qty}</Badge>}</Link></li>
            ))}</ul>
          )}
        </Section>
        <Section title="آخر الفواتير" actions={<Link href="/sales" className="link text-sm">الكل</Link>}>
          {recent.length === 0 ? <Empty>لا مبيعات بعد</Empty> : (
            <ul className="divide-y divide-stone-100 text-sm">{recent.map((r) => (
              <li key={r.id}><Link href={`/sales/view?id=${r.id}`} className="flex justify-between px-5 py-2 hover:bg-stone-50">
                <span><b>{r.number}</b> <span className="text-xs text-stone-500">{r.customer ?? "نقدي"} · {dateTimeLabel(r.date).slice(11)}</span></span>
                <span className="tabular-nums">{M(r.total)}{r.on_account > 0 && <span className="mr-1 text-xs text-amber-600">دين</span>}</span></Link></li>
            ))}</ul>
          )}
        </Section>
        <div className="space-y-5">
          <Section title="أكبر الديون" actions={<Link href="/customers?f=debt" className="link text-sm">الدفتر</Link>}>
            {debtors.length === 0 ? <Empty>لا توجد ديون 👍</Empty> : (
              <ul className="divide-y divide-stone-100 text-sm">{debtors.map((d) => (
                <li key={d.id}><Link href={`/customers/view?id=${d.id}`} className="flex justify-between px-5 py-2 hover:bg-stone-50"><span>{d.name}</span><b className="text-red-600">{M(d.b)}</b></Link></li>
              ))}</ul>
            )}
          </Section>
          {top.length > 0 && (
            <Section title="الأكثر مبيعاً هذا الشهر">
              <ul className="divide-y divide-stone-100 text-sm">{top.map((p, i) => (
                <li key={p.name} className="flex justify-between px-5 py-2"><span>{i + 1}. {p.name}</span><b>{p.qty} قطعة</b></li>
              ))}</ul>
            </Section>
          )}
        </div>
      </div>
    </>
  );
}
