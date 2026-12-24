"use client";
import BackupReminder from "@/components/BackupReminder";
import { useSP } from "@/lib/page";
import Link from "next/link";
import { debts, goldPrice, usedCurs, walletBalances } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { billsFor, monthTotals, txList } from "@/lib/data";
import { Empty, Flash, Section } from "@/components/ui";
import TxTable from "@/components/TxTable";
import { SubmitButton } from "@/components/client";
import { CURRENCIES, WALLET_KINDS, dayName, moneyC, monthShort, thisMonth, today } from "@/lib/utils";
import { payBill } from "./budget/actions";

/** Home: how much I have, two big buttons, and the last movements. Nothing else. */
export default function Home() {
  const sp = useSP() as { ok?: string; err?: string };
  const u = requireUser();
  const m = thisMonth();
  const ws = walletBalances().filter((w) => w.active);
  const curs = usedCurs();
  const gp = goldPrice();
  const totals = curs.map((c) => ({ c, v: ws.filter((w) => w.currency === c).reduce((a, w) => a + w.balance, 0), t: monthTotals(m, c) }));
  const money = totals.filter((x) => x.c !== "GOLD");
  const open = debts("d.closed = 0");
  const debtLines = curs.map((c) => ({
    c, lent: open.filter((d) => d.currency === c && d.direction === "lent").reduce((a, d) => a + d.remaining, 0),
    owe: open.filter((d) => d.currency === c && d.direction === "borrowed").reduce((a, d) => a + d.remaining, 0),
  })).filter((x) => x.lent || x.owe);
  const bills = billsFor(m).filter((b) => !b.paid_id);
  const day = new Date().getDate();
  const recent = txList("t.id IN (SELECT id FROM transactions ORDER BY date DESC, id DESC LIMIT 10)");
  const h = new Date().getHours();

  return (
    <div className="mx-auto max-w-2xl">
      <BackupReminder />
      <Flash msg={sp.ok} />
      {sp.err && <div className="mb-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{sp.err}</div>}
      <p className="mb-3 text-sm text-stone-500">{h < 12 ? "صباح الخير" : "مساء الخير"}، {u.name} · {dayName(today())}</p>

      <Link href="/wallets" className="mb-4 block rounded-3xl bg-brand-900 p-5 text-white shadow-lg" data-testid="balance-card">
        <p className="text-sm text-brand-200">رصيدي الآن</p>
        {totals.map((x, i) => (
          <p key={x.c} className={`${i === 0 ? "text-4xl" : "mt-1 text-2xl"} font-extrabold tabular-nums ${x.v < 0 ? "text-red-300" : ""}`} data-testid={`total-${x.c}`}>
            {x.c === "GOLD" && "🪙 "}{moneyC(x.v, x.c)}{x.c === "GOLD" && gp > 0 && <span className="mr-2 text-sm font-normal text-brand-200">≈ {moneyC(x.v * gp, "USD")}</span>}
          </p>
        ))}
        <div className="mt-3 flex flex-wrap gap-1.5">
          {ws.map((w) => <span key={w.id} className="rounded-full bg-white/10 px-2.5 py-1 text-xs">{WALLET_KINDS[w.kind]?.icon} {w.name}: {moneyC(w.balance, w.currency)}</span>)}
        </div>
      </Link>

      <div className="mb-2 grid grid-cols-2 gap-3">
        <Link href="/add?type=expense" className="rounded-2xl bg-red-600 py-6 text-center text-xl font-extrabold text-white shadow hover:bg-red-700" data-testid="btn-expense">➖ صرفت</Link>
        <Link href="/add?type=income" className="rounded-2xl bg-emerald-600 py-6 text-center text-xl font-extrabold text-white shadow hover:bg-emerald-700" data-testid="btn-income">➕ قبضت</Link>
      </div>
      <Link href="/add?type=transfer" className="mb-5 block text-center text-sm text-sky-700 underline">⇄ تحويل بين المحافظ أو تصريف عملة</Link>

      <div className="card mb-5 divide-y divide-stone-100 text-sm">
        {money.map((x) => (
          <div key={x.c} className="flex items-center justify-between px-4 py-3">
            <span className="text-stone-500">{monthShort(m)}{money.length > 1 ? ` (${CURRENCIES[x.c].label})` : ""}</span>
            <span className="flex gap-4 tabular-nums"><span className="text-emerald-700">دخل {moneyC(x.t.income, x.c)}</span><span className="text-red-600">صرف {moneyC(x.t.expense, x.c)}</span></span>
          </div>
        ))}
        {debtLines.map((x) => (
          <Link key={x.c} href="/debts" className="flex items-center justify-between px-4 py-3 hover:bg-stone-50">
            <span className="text-stone-500">الديون</span>
            <span className="flex gap-4 tabular-nums">{x.lent > 0 && <span className="text-brand-700">لي {moneyC(x.lent, x.c)}</span>}{x.owe > 0 && <span className="text-red-600">علي {moneyC(x.owe, x.c)}</span>}</span>
          </Link>
        ))}
      </div>

      {bills.length > 0 && (
        <Section title="التزامات هذا الشهر" className="mb-5">
          <ul className="divide-y divide-stone-100">{bills.map((b) => (
            <li key={b.id} className="flex items-center justify-between gap-2 px-4 py-2.5 text-sm">
              <span>{b.icon} {b.name} <span className="block text-xs text-stone-500">يوم {b.day} · {moneyC(b.amount, b.cur)}{b.day < day ? " · متأخر" : ""}</span></span>
              <form action={payBill.bind(null, b.id)}><input type="hidden" name="back" value="/" /><SubmitButton className="btn-ghost btn-sm">{b.type === "income" ? "استلمت" : "دفعت"}</SubmitButton></form>
            </li>
          ))}</ul>
        </Section>
      )}

      <Section title="آخر الحركات" actions={<Link href="/transactions" className="link text-sm">الكل</Link>}>
        {recent.length ? <TxTable rows={recent} /> : <Empty>اضغط «صرفت» أو «قبضت» لتسجيل أول حركة</Empty>}
      </Section>
    </div>
  );
}
