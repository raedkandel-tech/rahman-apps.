"use client";
import { useSP } from "@/lib/page";
import Link from "next/link";
import { currency, walletBalances } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { activeWallets, cats } from "@/lib/data";
import { Flash, PageHeader, Section } from "@/components/ui";
import { ExcelBar } from "@/components/ExcelTools";
import { SubmitButton } from "@/components/client";
import TxForm from "@/components/TxForm";
import { WALLET_KINDS, money, today } from "@/lib/utils";
import { addTx } from "../actions";
import { addWallet } from "./actions";

export default function WalletsPage() {
  const searchParams = useSP() as { ok?: string; err?: string };
  requireUser();
  const sp = searchParams;
  const { symbol, decimals } = currency();
  const M = (n: number) => money(n, symbol, decimals);
  const ws = walletBalances();
  const total = ws.filter((w) => w.active).reduce((a, w) => a + w.balance, 0);
  return (
    <>
      <PageHeader title="المحافظ والحسابات" subtitle="أين يوجد مالك: نقد، بنك، شام كاش، حصّالة..." actions={<ExcelBar ids={["wallets"]} />} />
      <Flash msg={sp.ok} />
      {sp.err && <div className="mb-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{sp.err}</div>}
      <div className="mb-5 rounded-2xl bg-brand-900 p-6 text-white">
        <p className="text-sm text-brand-200">مجموع ما تملكه في كل المحافظ</p>
        <p className="mt-1 text-4xl font-extrabold">{M(total)}</p>
      </div>
      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {ws.map((w) => (
          <Link key={w.id} href={`/wallets/view?id=${w.id}`} className={`card card-pad transition hover:-translate-y-0.5 hover:shadow-md ${w.active ? "" : "opacity-50"}`}>
            <div className="flex items-center justify-between"><span className="text-2xl">{WALLET_KINDS[w.kind]?.icon ?? "👛"}</span><span className="text-xs text-stone-400">{WALLET_KINDS[w.kind]?.label}</span></div>
            <p className="mt-3 font-bold text-stone-700">{w.name}</p>
            <p className={`text-2xl font-extrabold tabular-nums ${w.balance < 0 ? "text-red-600" : "text-brand-800"}`}>{M(w.balance)}</p>
          </Link>
        ))}
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <Section title="تحويل بين المحافظ (مثال: سحب من شام كاش إلى النقد)">
          <div className="p-5"><TxForm action={addTx} cats={cats()} wallets={activeWallets()} today={today()} init={{ type: "transfer" }} back="/wallets" submit="تحويل" compact /></div>
        </Section>
        <Section title="محفظة جديدة" className="self-start">
          <form action={addWallet} className="space-y-3 p-5">
            <input name="name" required placeholder="الاسم (مثال: حساب البنك التجاري)" className="input" />
            <select name="kind" className="input">{Object.entries(WALLET_KINDS).map(([k, v]) => <option key={k} value={k}>{v.icon} {v.label}</option>)}</select>
            <input name="opening" inputMode="decimal" placeholder="الرصيد الحالي فيها" className="input" />
            <SubmitButton className="btn-primary w-full">إضافة</SubmitButton>
          </form>
        </Section>
      </div>
    </>
  );
}
