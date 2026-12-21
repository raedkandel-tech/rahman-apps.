"use client";
import { useSP } from "@/lib/page";
import Link from "next/link";
import { currency, debts } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { activeWallets } from "@/lib/data";
import { Badge, Empty, Flash, PageHeader, Section, Stat } from "@/components/ui";
import { ExcelBar } from "@/components/ExcelTools";
import DebtForm from "@/components/DebtForm";
import { dateLabel, money, today } from "@/lib/utils";
import { addDebt } from "./actions";

export default function DebtsPage() {
  const searchParams = useSP() as { ok?: string; err?: string; all?: string };
  requireUser();
  const sp = searchParams;
  const { symbol, decimals } = currency();
  const M = (n: number) => money(n, symbol, decimals);
  const list = debts(sp.all ? "1=1" : "d.closed = 0");
  const lent = list.filter((d) => d.direction === "lent"), borrowed = list.filter((d) => d.direction === "borrowed");
  const sum = (a: typeof list) => a.filter((d) => !d.closed).reduce((s, d) => s + d.remaining, 0);
  const Card = ({ d }: { d: (typeof list)[number] }) => {
    const late = !d.closed && d.due_date && d.due_date < today();
    return (
      <Link href={`/debts/view?id=${d.id}`} className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-stone-50">
        <div><p className="font-semibold">{d.person}</p><p className="text-xs text-stone-500">{dateLabel(d.date)}{d.due_date && ` · السداد ${dateLabel(d.due_date)}`}{d.note && ` · ${d.note}`}</p></div>
        <div className="text-left">
          <p className={`font-bold tabular-nums ${d.closed ? "text-stone-400 line-through" : d.direction === "lent" ? "text-brand-700" : "text-red-600"}`}>{M(d.remaining)}</p>
          {d.closed ? <Badge tone="green">مسدد</Badge> : late ? <Badge tone="red">متأخر</Badge> : d.paid > 0 ? <span className="text-xs text-stone-500">من {M(d.total)}</span> : null}
        </div>
      </Link>
    );
  };
  return (
    <>
      <PageHeader title="الديون" subtitle="ما لك عند الناس وما عليك لهم" actions={<><ExcelBar ids={["debts"]} /><Link href={sp.all ? "/debts" : "/debts?all=1"} className="btn-ghost">{sp.all ? "المفتوحة فقط" : "عرض المسددة أيضاً"}</Link></>} />
      <Flash msg={sp.ok} />
      {sp.err && <div className="mb-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{sp.err}</div>}
      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        <Stat label="لي عند الناس" value={M(sum(lent))} tone="brand" />
        <Stat label="علي للناس" value={M(sum(borrowed))} tone="red" />
        <Stat label="الصافي" value={M(sum(lent) - sum(borrowed))} tone="gold" />
      </div>
      <div className="grid gap-5 xl:grid-cols-[1fr_1fr_340px]">
        <Section title={`💚 لي عند الناس (${lent.length})`}>{lent.length ? <div className="divide-y divide-stone-100">{lent.map((d) => <Card key={d.id} d={d} />)}</div> : <Empty>لا يوجد</Empty>}</Section>
        <Section title={`❤️ علي للناس (${borrowed.length})`}>{borrowed.length ? <div className="divide-y divide-stone-100">{borrowed.map((d) => <Card key={d.id} d={d} />)}</div> : <Empty>لا يوجد</Empty>}</Section>
        <Section title="دين جديد" className="self-start"><DebtForm action={addDebt} wallets={activeWallets()} today={today()} /></Section>
      </div>
    </>
  );
}
