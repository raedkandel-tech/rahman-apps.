"use client";
import BackupReminder from "@/components/BackupReminder";
import { useSP } from "@/lib/page";
import Link from "next/link";
import { all, currency, debts, walletBalances } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { activeWallets, billsFor, budgets, cats, monthTotals, spendByCategory, txList } from "@/lib/data";
import { Badge, Empty, Flash, Section, Stat } from "@/components/ui";
import { ExcelHub } from "@/components/ExcelTools";
import TxForm from "@/components/TxForm";
import TxTable from "@/components/TxTable";
import BudgetBar from "@/components/BudgetBar";
import { SubmitButton } from "@/components/client";
import { WALLET_KINDS, dayName, money, monthEnd, monthLabel, monthShort, shiftMonth, thisMonth, today } from "@/lib/utils";
import { addTx } from "./actions";
import { payBill } from "./budget/actions";

export default function Home() {
  const searchParams = useSP() as { ok?: string; err?: string };
  const u = requireUser();
  const sp = searchParams;
  const { symbol, decimals } = currency();
  const M = (n: number) => money(n, symbol, decimals);
  const m = thisMonth();
  const t = monthTotals(m), prev = monthTotals(shiftMonth(m, -1));
  const ws = walletBalances().filter((w) => w.active);
  const total = ws.reduce((a, w) => a + w.balance, 0);
  const ds = debts("d.closed = 0");
  const lent = ds.filter((d) => d.direction === "lent").reduce((a, d) => a + d.remaining, 0);
  const owe = ds.filter((d) => d.direction === "borrowed").reduce((a, d) => a + d.remaining, 0);
  const months = Array.from({ length: 6 }, (_, i) => shiftMonth(m, i - 5)).map((p) => ({ p, ...monthTotals(p) }));
  const maxV = Math.max(1, ...months.flatMap((x) => [x.income, x.expense]));
  const top = spendByCategory(`${m}-01`, monthEnd(m)).slice(0, 6);
  const bs = budgets(m).slice(0, 5);
  const bills = billsFor(m).filter((b) => !b.paid_id);
  const recent = txList("t.id IN (SELECT id FROM transactions ORDER BY date DESC, id DESC LIMIT 8)");
  const savingRate = t.income > 0 ? Math.round(((t.income - t.expense) / t.income) * 100) : null;
  const goals = all<{ id: number; name: string; icon: string; target: number; saved: number }>("SELECT g.id, g.name, g.icon, g.target, COALESCE((SELECT SUM(amount) FROM goal_moves WHERE goal_id = g.id),0) AS saved FROM goals g WHERE g.done = 0 LIMIT 3");
  const dayOfMonth = new Date().getDate(), daysInMonth = Number(monthEnd(m).slice(8));
  const h = new Date().getHours();

  return (
    <>
      <BackupReminder />
      <Flash msg={sp.ok} />
      {sp.err && <div className="mb-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{sp.err}</div>}
      <div className="mb-6">
        <p className="text-sm text-stone-500">{dayName(today())} {today().split("-").reverse().join("/")}</p>
        <h1 className="text-2xl font-bold text-brand-900">{h < 12 ? "صباح الخير" : "مساء الخير"}، {u.name} 👋</h1>
      </div>
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="كل ما تملكه الآن" value={M(total)} tone="gold" hint={`${ws.length} محافظ`} href="/wallets" />
        <Stat label={`دخل ${monthShort(m)}`} value={M(t.income)} tone="brand" hint={`الشهر الماضي ${M(prev.income)}`} href="/transactions?type=income" />
        <Stat label={`مصروف ${monthShort(m)}`} value={M(t.expense)} tone="red" hint={`متوسط يومي ${M(t.expense / dayOfMonth)} · المتوقع للشهر ${M((t.expense / dayOfMonth) * daysInMonth)}`} href="/transactions?type=expense" />
        <Stat label="الادخار هذا الشهر" value={M(t.income - t.expense)} tone={t.income - t.expense >= 0 ? "blue" : "red"} hint={savingRate !== null ? `نسبة الادخار ${savingRate}٪` : undefined} />
      </div>

      <ExcelHub />

      <div className="mb-5 grid gap-5 xl:grid-cols-[1fr_380px]">
        <div className="min-w-0 space-y-5">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {ws.map((w) => (
              <Link key={w.id} href={`/wallets/view?id=${w.id}`} className="card card-pad hover:shadow-md">
                <p className="text-sm text-stone-500">{WALLET_KINDS[w.kind]?.icon} {w.name}</p>
                <p className={`mt-1 text-xl font-extrabold tabular-nums ${w.balance < 0 ? "text-red-600" : "text-brand-800"}`}>{M(w.balance)}</p>
              </Link>
            ))}
          </div>
          <Section title="الدخل والمصروف — آخر 6 أشهر" actions={<span className="flex gap-3 text-xs"><span className="flex items-center gap-1"><i className="h-2.5 w-2.5 rounded-sm bg-brand-500" /> دخل</span><span className="flex items-center gap-1"><i className="h-2.5 w-2.5 rounded-sm bg-red-400" /> مصروف</span></span>}>
            <div className="flex h-60 items-end gap-4 px-5 pt-6 pb-4">
              {months.map((x) => (
                <div key={x.p} className="flex flex-1 flex-col items-center gap-1.5">
                  <div className="flex h-44 w-full items-end justify-center gap-1">
                    <div className="w-1/3 rounded-t-md bg-brand-500" style={{ height: `${(x.income / maxV) * 100}%` }} title={M(x.income)} />
                    <div className="w-1/3 rounded-t-md bg-red-400" style={{ height: `${(x.expense / maxV) * 100}%` }} title={M(x.expense)} />
                  </div>
                  <span className={`text-xs ${x.p === m ? "font-bold text-brand-800" : "text-stone-500"}`}>{monthShort(x.p)}</span>
                  <span className={`text-[11px] tabular-nums ${x.income - x.expense < 0 ? "text-red-600" : "text-emerald-700"}`}>{Math.round(x.income - x.expense).toLocaleString("en-US")}</span>
                </div>
              ))}
            </div>
          </Section>
          <div className="grid gap-5 lg:grid-cols-2">
            <Section title={`أين ذهب المال؟ (${monthLabel(m)})`} actions={<Link href="/reports" className="link text-sm">التقارير</Link>}>
              {top.length === 0 ? <Empty>لا مصاريف بعد</Empty> : (
                <div className="space-y-3 p-5">{top.map((c) => (
                  <div key={c.name}><div className="flex justify-between text-sm"><span>{c.icon} {c.name}</span><b className="tabular-nums">{M(c.v)}</b></div>
                    <div className="mt-1 h-2 rounded-full bg-stone-100"><div className="h-2 rounded-full bg-gold-400" style={{ width: `${(c.v / Math.max(1, t.expense)) * 100}%` }} /></div></div>
                ))}</div>
              )}
            </Section>
            <Section title="الميزانية" actions={<Link href="/budget" className="link text-sm">تعديل</Link>}>
              {bs.length === 0 ? <Empty><Link className="link" href="/budget">حدّد سقفاً شهرياً لبنود مصاريفك</Link></Empty> : <div className="space-y-4 p-5">{bs.map((b) => <BudgetBar key={b.id} {...b} M={M} />)}</div>}
            </Section>
          </div>
          <Section title="آخر الحركات" actions={<Link href="/transactions" className="link text-sm">الكل</Link>}>{recent.length ? <TxTable rows={recent} sym={symbol} dec={decimals} /> : <Empty>سجّل أول حركة من النموذج</Empty>}</Section>
        </div>
        <div className="space-y-5">
          <Section title="➕ تسجيل سريع"><div className="p-5"><TxForm action={addTx} cats={cats()} wallets={activeWallets()} today={today()} back="/" compact /></div></Section>
          {bills.length > 0 && (
            <Section title="التزامات هذا الشهر لم تُسجّل">
              <ul className="divide-y divide-stone-100">{bills.map((b) => (
                <li key={b.id} className="flex items-center justify-between gap-2 px-5 py-2.5 text-sm">
                  <span>{b.icon} {b.name} <span className="block text-xs text-stone-500">يوم {b.day} · {M(b.amount)}</span></span>
                  <form action={payBill.bind(null, b.id)} className="flex items-center gap-1.5"><input type="hidden" name="back" value="/" />
                    {b.day < dayOfMonth && <Badge tone="red">متأخر</Badge>}<SubmitButton className="btn-ghost btn-sm">{b.type === "income" ? "استلمت" : "دفعت"}</SubmitButton></form>
                </li>
              ))}</ul>
            </Section>
          )}
          <Section title="الديون" actions={<Link href="/debts" className="link text-sm">الكل</Link>}>
            <div className="grid grid-cols-2 divide-x divide-x-reverse divide-stone-100 text-center">
              <div className="p-4"><p className="text-xs text-stone-500">لي عند الناس</p><p className="text-lg font-bold text-brand-700">{M(lent)}</p></div>
              <div className="p-4"><p className="text-xs text-stone-500">علي للناس</p><p className="text-lg font-bold text-red-600">{M(owe)}</p></div>
            </div>
          </Section>
          {goals.length > 0 && (
            <Section title="أهدافي" actions={<Link href="/goals" className="link text-sm">الكل</Link>}>
              <div className="space-y-3 p-5">{goals.map((g) => (
                <div key={g.id}><div className="flex justify-between text-sm"><span>{g.icon} {g.name}</span><span className="text-stone-500">{Math.round((g.saved / g.target) * 100)}٪</span></div>
                  <div className="mt-1 h-2 rounded-full bg-stone-100"><div className="h-2 rounded-full bg-brand-500" style={{ width: `${Math.min(100, (g.saved / g.target) * 100)}%` }} /></div></div>
              ))}</div>
            </Section>
          )}
        </div>
      </div>
    </>
  );
}
