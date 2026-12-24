"use client";
import { useSP } from "@/lib/page";
import { ExcelButton } from "@/components/FileButtons";
import Link from "next/link";
import { all, mainCur, usedCurs } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { monthTotals, spendByCategory } from "@/lib/data";
import { Empty, PageHeader, Section, Stat } from "@/components/ui";
import { PrintButton } from "@/components/client";
import { I } from "@/components/icons";
import { CURRENCIES, moneyC, monthEnd, monthLabel, shiftMonth, thisMonth } from "@/lib/utils";

const COLORS = ["#2b9787", "#d4ab45", "#e05d5d", "#5b7cc0", "#8e6bbf", "#48b3a2", "#e08a3c", "#94701f", "#7dcfc0", "#b0b0b0"];

export default function Reports() {
  const searchParams = useSP() as { m?: string; y?: string; cur?: string };
  requireUser();
  const sp = searchParams;
  // one currency at a time: dollars and liras are never added together
  const curs = usedCurs();
  const cur = sp.cur && curs.includes(sp.cur) ? sp.cur : mainCur();
  const M = (n: number) => moneyC(n, cur);
  const cq = cur === mainCur() ? "" : `&cur=${cur}`;
  const yearMode = !!sp.y;
  const m = sp.m || thisMonth();
  const y = sp.y || thisMonth().slice(0, 4);
  const from = yearMode ? `${y}-01-01` : `${m}-01`, to = yearMode ? `${y}-12-31` : monthEnd(m);
  const exp = spendByCategory(from, to, "expense", cur), inc = spendByCategory(from, to, "income", cur);
  const tExp = exp.reduce((a, c) => a + c.v, 0), tInc = inc.reduce((a, c) => a + c.v, 0);
  const months = yearMode ? Array.from({ length: 12 }, (_, i) => `${y}-${String(i + 1).padStart(2, "0")}`).filter((p) => p <= thisMonth()).map((p) => ({ p, ...monthTotals(p, cur) })) : [];
  const biggest = all<{ date: string; amount: number; note: string | null; cat: string | null }>(
    "SELECT t.date, t.amount, t.note, c.name AS cat FROM transactions t JOIN wallets w ON w.id = t.wallet_id LEFT JOIN categories c ON c.id = t.category_id WHERE t.type = 'expense' AND t.date BETWEEN ? AND ? AND w.currency = ? ORDER BY t.amount DESC LIMIT 8", from, to, cur);
  // donut
  let acc = 0;
  const slices = exp.slice(0, 9).map((c, i) => { const s = acc; acc += c.v / Math.max(1, tExp); return { ...c, s, e: acc, color: COLORS[i] }; });
  if (exp.length > 9) slices.push({ ...exp[9], name: "أخرى", v: exp.slice(9).reduce((a, c) => a + c.v, 0), s: acc, e: 1, color: COLORS[9] });
  const arc = (s: number, e: number) => {
    const p = (t: number) => [50 + 40 * Math.sin(2 * Math.PI * t), 50 - 40 * Math.cos(2 * Math.PI * t)];
    const [x1, y1] = p(s), [x2, y2] = p(Math.min(e, 0.9999));
    return `M ${x1} ${y1} A 40 40 0 ${e - s > 0.5 ? 1 : 0} 1 ${x2} ${y2}`;
  };
  return (
    <>
      <PageHeader title="التقارير" subtitle={yearMode ? `سنة ${y}` : monthLabel(m)}
        actions={<>
          {yearMode ? <>
            <Link href={`/reports?y=${Number(y) - 1}${cq}`} className="btn-ghost">→ {Number(y) - 1}</Link><Link href={`/reports?${cq.slice(1)}`} className="btn-ghost">تقرير شهري</Link>
          </> : <>
            <Link href={`/reports?m=${shiftMonth(m, -1)}${cq}`} className="btn-ghost">→ السابق</Link>
            {m < thisMonth() && <Link href={`/reports?m=${shiftMonth(m, 1)}${cq}`} className="btn-ghost">التالي ←</Link>}
            <Link href={`/reports?y=${m.slice(0, 4)}${cq}`} className="btn-ghost">تقرير سنوي</Link>
          </>}
          <ExcelButton m={yearMode ? undefined : m} y={yearMode ? String(y) : undefined} />
          <PrintButton />
        </>} />
      {curs.length > 1 && (
        <div className="mb-4 flex gap-2" data-testid="cur-tabs">
          {curs.map((c) => <Link key={c} href={`/reports?${yearMode ? `y=${y}` : `m=${m}`}${c === mainCur() ? "" : `&cur=${c}`}`} className={`rounded-full px-4 py-1.5 text-sm ${c === cur ? "bg-brand-700 font-bold text-white" : "bg-stone-100 text-stone-600"}`}>{CURRENCIES[c].label}</Link>)}
        </div>
      )}
      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        <Stat label="الدخل" value={M(tInc)} tone="brand" />
        <Stat label="المصروف" value={M(tExp)} tone="red" />
        <Stat label="الادخار" value={M(tInc - tExp)} tone={tInc >= tExp ? "gold" : "red"} hint={tInc ? `${Math.round(((tInc - tExp) / tInc) * 100)}٪ من الدخل` : undefined} />
      </div>
      {yearMode && (
        <Section title="شهر بشهر" className="mb-5">
          <table className="table"><thead><tr><th>الشهر</th><th>الدخل</th><th>المصروف</th><th>الادخار</th></tr></thead>
            <tbody>{months.map((x) => <tr key={x.p}><td><Link className="link" href={`/reports?m=${x.p}${cq}`}>{monthLabel(x.p)}</Link></td><td>{M(x.income)}</td><td>{M(x.expense)}</td><td className={x.income - x.expense < 0 ? "font-bold text-red-600" : "font-bold text-emerald-700"}>{M(x.income - x.expense)}</td></tr>)}</tbody></table>
        </Section>
      )}
      <div className="grid gap-5 lg:grid-cols-2">
        <Section title="توزيع المصاريف">
          {exp.length === 0 ? <Empty>لا مصاريف</Empty> : (
            <div className="flex flex-col items-center gap-5 p-5 sm:flex-row">
              <svg viewBox="0 0 100 100" className="h-48 w-48 shrink-0">
                {slices.length === 1 ? <circle cx="50" cy="50" r="40" fill="none" stroke={slices[0].color} strokeWidth="16" /> :
                  slices.map((s) => <path key={s.name} d={arc(s.s, s.e)} fill="none" stroke={s.color} strokeWidth="16" />)}
                <text x="50" y="48" textAnchor="middle" fontSize="7" fill="#78716c">المصروف</text>
                <text x="50" y="58" textAnchor="middle" fontSize="8" fontWeight="700" fill="#173f3b">{Math.round(tExp).toLocaleString("en-US")}</text>
              </svg>
              <ul className="w-full space-y-1.5 text-sm">{slices.map((s) => (
                <li key={s.name} className="flex items-center justify-between gap-2"><span className="flex items-center gap-2"><i className="h-3 w-3 rounded-sm" style={{ background: s.color }} />{s.icon} {s.name}</span><span className="tabular-nums text-stone-600">{Math.round((s.v / tExp) * 100)}٪</span></li>
              ))}</ul>
            </div>
          )}
        </Section>
        <Section title="المصاريف حسب البند">
          <table className="table"><thead><tr><th>البند</th><th>عدد</th><th>المبلغ</th>{!yearMode && <th>الميزانية</th>}</tr></thead>
            <tbody>{exp.map((c) => <tr key={c.name}><td>{c.icon} {c.name}</td><td>{c.n}</td><td className="font-semibold">{M(c.v)}</td>{!yearMode && <td className={c.budget && c.v > c.budget ? "text-red-600" : "text-stone-500"}>{c.budget ? M(c.budget) : "—"}</td>}</tr>)}</tbody></table>
        </Section>
        <Section title="مصادر الدخل">
          {inc.length === 0 ? <Empty>لا دخل مسجل</Empty> : <table className="table"><tbody>{inc.map((c) => <tr key={c.name}><td>{c.icon} {c.name}</td><td className="font-semibold text-emerald-700">{M(c.v)}</td><td className="text-stone-500">{Math.round((c.v / tInc) * 100)}٪</td></tr>)}</tbody></table>}
        </Section>
        <Section title="أكبر المصاريف">
          {biggest.length === 0 ? <Empty>—</Empty> : <table className="table"><tbody>{biggest.map((b, i) => <tr key={i}><td className="text-stone-500">{b.date.slice(5).split("-").reverse().join("/")}</td><td>{b.cat ?? "—"}{b.note && <span className="block text-xs text-stone-500">{b.note}</span>}</td><td className="font-semibold">{M(b.amount)}</td></tr>)}</tbody></table>}
        </Section>
      </div>
    </>
  );
}
