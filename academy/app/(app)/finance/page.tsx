"use client";
import { useSP } from "@/lib/page";
import { ExcelButton } from "@/components/FileButtons";
import Link from "next/link";
import { all, get, getSettings } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { monthTotals } from "@/lib/finance";
import { curOf, moneyC, monthLabel, sym, thisMonth } from "@/lib/utils";
import { CurTabs, Empty, PageHeader, Section, Stat, TableWrap } from "@/components/ui";
import { AutoSubmitSelect, PrintButton } from "@/components/client";
import { I } from "@/components/icons";

export default function Finance() {
  const searchParams = useSP() as { year?: string; cur?: string };
  requireUser("finance");
  const sp = searchParams;
  const C = curOf(searchParams.cur);
  const cur = sym(C);
  void getSettings;
  const nowY = Number(thisMonth().slice(0, 4));
  const year = Number(sp.year) || nowY;
  const months = Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, "0")}`);
  const rows = months.map((m) => ({ m, ...monthTotals(m, C) }));
  const y = rows.reduce((a, r) => ({ income: a.income + r.income, expenses: a.expenses + r.expenses, billed: a.billed + r.billed }), { income: 0, expenses: 0, billed: 0 });
  const net = y.income - y.expenses;
  const margin = y.income ? Math.round((net / y.income) * 100) : 0;
  const yl = `${year}-%`;

  const byProgram = all<{ name: string; v: number; n: number }>(
    `SELECT COALESCE(pr.name,'بدون برنامج') AS name, SUM(p.amount) AS v, COUNT(DISTINCT p.student_id) AS n FROM payments p
       JOIN students s ON s.id = p.student_id LEFT JOIN programs pr ON pr.id = s.program_id WHERE p.date LIKE ? AND p.currency = ? GROUP BY pr.name ORDER BY v DESC`, yl, C);
  const byCountry = all<{ name: string; v: number }>(
    `SELECT COALESCE(s.country,'غير محدد') AS name, SUM(p.amount) AS v FROM payments p JOIN students s ON s.id = p.student_id WHERE p.date LIKE ? AND p.currency = ? GROUP BY s.country ORDER BY v DESC LIMIT 8`, yl, C);
  const byMethod = all<{ name: string; v: number }>("SELECT method AS name, SUM(amount) AS v FROM payments WHERE date LIKE ? AND currency = ? GROUP BY method ORDER BY v DESC", yl, C);
  const byExpense = all<{ name: string; v: number }>("SELECT category AS name, SUM(amount) AS v FROM expenses WHERE date LIKE ? AND currency = ? GROUP BY category ORDER BY v DESC", yl, C);
  const debtors = all<{ id: number; name: string; phone: string | null; v: number; n: number }>(
    `SELECT s.id, s.name, s.phone, SUM((i.amount - i.discount) - COALESCE((SELECT SUM(x.amount) FROM payments x WHERE x.invoice_id = i.id),0)) AS v, COUNT(*) AS n
       FROM invoices i JOIN students s ON s.id = i.student_id WHERE i.status IN ('unpaid','partial') AND i.currency = ? GROUP BY s.id HAVING v > 0 ORDER BY v DESC LIMIT 10`, C);
  const firstYear = Number(get<{ y: string | null }>("SELECT MIN(substr(date,1,4)) AS y FROM payments")!.y ?? nowY);
  const years = Array.from({ length: nowY - Math.min(firstYear, nowY) + 1 }, (_, i) => nowY - i);

  const Bars = ({ data, color }: { data: { name: string; v: number }[]; color: string }) => {
    const max = Math.max(1, ...data.map((d) => d.v));
    return data.length === 0 ? <Empty>لا توجد بيانات</Empty> : (
      <div className="space-y-3 p-5">{data.map((d) => (
        <div key={d.name}>
          <div className="mb-1 flex justify-between text-sm"><span>{d.name}</span><b className="tabular-nums">{moneyC(d.v, C)}</b></div>
          <div className="h-2 rounded-full bg-stone-100"><div className={`h-2 rounded-full ${color}`} style={{ width: `${(d.v / max) * 100}%` }} /></div>
        </div>))}</div>
    );
  };

  return (
    <div>
      <PageHeader title="التقارير المالية" subtitle={`قائمة الدخل والتحليل المالي لعام ${year} — بال${C === "SYP" ? "ليرة السورية" : "دولار"}`}
        actions={<>
          <CurTabs value={C} href={(c) => `/finance?year=${year}&cur=${c}`} />
          <form><input type="hidden" name="cur" value={C} /><AutoSubmitSelect name="year" defaultValue={String(year)} className="input">{years.map((y) => <option key={y}>{y}</option>)}</AutoSubmitSelect></form>
          <ExcelButton q={`type=pnl&year=${year}&cur=${C}`} className="btn-ghost" label="Excel" />
          <PrintButton label="طباعة التقرير" />
        </>} />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="إجمالي الإيرادات" value={moneyC(y.income, C)} hint={`من ${moneyC(y.billed, C)} مفوتر`} tone="brand" icon={I.payment} />
        <Stat label="إجمالي المصروفات" value={moneyC(y.expenses, C)} tone="gold" icon={I.expense} />
        <Stat label="صافي الربح" value={moneyC(net, C)} hint={`هامش الربح ${margin}%`} tone={net >= 0 ? "blue" : "red"} icon={I.chart} />
        <Stat label="نسبة التحصيل" value={`${y.billed ? Math.round((y.income / y.billed) * 100) : 0}%`} hint="المقبوض ÷ المفوتر" tone="brand" icon={I.invoice} />
      </div>

      <Section title={`قائمة الدخل الشهرية — ${year}`} className="mt-6">
        <TableWrap><table className="table">
          <thead><tr><th>الشهر</th><th>المفوتر</th><th>المقبوضات</th><th>المصروفات</th><th>صافي الربح</th><th className="w-1/4"></th></tr></thead>
          <tbody>
            {rows.map((r) => {
              const n = r.income - r.expenses;
              return (
                <tr key={r.m}>
                  <td className="font-semibold">{monthLabel(r.m)}</td>
                  <td className="tabular-nums text-stone-500">{moneyC(r.billed, C)}</td>
                  <td className="tabular-nums text-brand-700">{moneyC(r.income, C)}</td>
                  <td className="tabular-nums text-gold-600">{moneyC(r.expenses, C)}</td>
                  <td className={`tabular-nums font-bold ${n < 0 ? "text-red-600" : ""}`}>{moneyC(n, C)}</td>
                  <td><div className="h-2 rounded-full bg-stone-100"><div className={`h-2 rounded-full ${n < 0 ? "bg-red-400" : "bg-brand-500"}`} style={{ width: `${Math.min(100, (Math.abs(n) / Math.max(1, ...rows.map((x) => Math.abs(x.income - x.expenses)))) * 100)}%` }} /></div></td>
                </tr>);
            })}
            <tr className="bg-brand-50 font-bold"><td>المجموع</td><td className="tabular-nums">{moneyC(y.billed, C)}</td><td className="tabular-nums">{moneyC(y.income, C)}</td><td className="tabular-nums">{moneyC(y.expenses, C)}</td><td className="tabular-nums">{moneyC(net, C)}</td><td /></tr>
          </tbody>
        </table></TableWrap>
      </Section>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Section title="الإيرادات حسب البرنامج"><Bars data={byProgram} color="bg-brand-500" /></Section>
        <Section title="المصروفات حسب البند"><Bars data={byExpense} color="bg-gold-400" /></Section>
        <Section title="الإيرادات حسب الدولة"><Bars data={byCountry} color="bg-sky-500" /></Section>
        <Section title="الإيرادات حسب طريقة الدفع"><Bars data={byMethod} color="bg-brand-300" /></Section>
      </div>

      <Section title="أعلى المستحقات غير المحصّلة" className="mt-6" actions={<Link href="/messages?audience=debtors" className="btn-ghost btn-sm text-emerald-700">{I.whatsapp} تذكير جماعي</Link>}>
        {debtors.length === 0 ? <Empty>لا توجد مستحقات</Empty> : (
          <TableWrap><table className="table">
            <thead><tr><th>الطالب</th><th>عدد الفواتير</th><th>المبلغ المستحق</th></tr></thead>
            <tbody>{debtors.map((d) => (
              <tr key={d.id}><td><Link href={`/students/view?id=${d.id}`} className="link">{d.name}</Link></td><td className="tabular-nums">{d.n}</td><td className="font-bold tabular-nums text-red-600">{moneyC(d.v, C)}</td></tr>
            ))}</tbody>
          </table></TableWrap>
        )}
      </Section>
    </div>
  );
}
