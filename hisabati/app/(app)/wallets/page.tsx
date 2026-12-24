"use client";
import { useSP } from "@/lib/page";
import Link from "next/link";
import { goldPrice, mainCur, usedCurs, walletBalances } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { activeWallets, cats } from "@/lib/data";
import { Flash, PageHeader, Section } from "@/components/ui";
import { ExcelBar } from "@/components/ExcelTools";
import { SubmitButton } from "@/components/client";
import TxForm from "@/components/TxForm";
import { CURRENCIES, WALLET_KINDS, moneyC, today } from "@/lib/utils";
import { addTx } from "../actions";
import { addGoldWallet, addWallet, setGoldPrice } from "./actions";

export default function WalletsPage() {
  const searchParams = useSP() as { ok?: string; err?: string };
  requireUser();
  const sp = searchParams;
  const ws = walletBalances();
  const gp = goldPrice();
  const hasGold = ws.some((w) => w.active && w.currency === "GOLD");
  const gold = ws.filter((w) => w.active && w.currency === "GOLD").reduce((a, w) => a + w.balance, 0);
  const totals = usedCurs().map((c) => ({ c, v: ws.filter((w) => w.active && w.currency === c).reduce((a, w) => a + w.balance, 0) }));
  return (
    <>
      <PageHeader title="المحافظ والحسابات" subtitle="أين يوجد مالك: نقد، بنك، شام كاش، حصّالة..." actions={<ExcelBar ids={["wallets"]} />} />
      <Flash msg={sp.ok} />
      {sp.err && <div className="mb-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{sp.err}</div>}
      <div className="mb-5 rounded-2xl bg-brand-900 p-6 text-white">
        <p className="text-sm text-brand-200">مجموع ما تملكه في كل المحافظ</p>
        {totals.map((t, i) => <p key={t.c} className={`mt-1 font-extrabold ${i ? "text-2xl" : "text-4xl"}`}>{moneyC(t.v, t.c)}</p>)}
      </div>
      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {ws.map((w) => (
          <Link key={w.id} href={`/wallets/view?id=${w.id}`} className={`card card-pad transition hover:-translate-y-0.5 hover:shadow-md ${w.active ? "" : "opacity-50"}`}>
            <div className="flex items-center justify-between"><span className="text-2xl">{WALLET_KINDS[w.kind]?.icon ?? "👛"}</span><span className="text-xs text-stone-400">{WALLET_KINDS[w.kind]?.label}</span></div>
            <p className="mt-3 font-bold text-stone-700">{w.name}</p>
            <p className={`text-2xl font-extrabold tabular-nums ${w.balance < 0 ? "text-red-600" : "text-brand-800"}`}>{moneyC(w.balance, w.currency)}</p>
          </Link>
        ))}
      </div>
      <Section title="🪙 ادخار الذهب (بالغرام)" className="mb-5">
        <div className="space-y-3 p-5 text-sm" data-testid="gold-card">
          {gold ? (
            <p>عندك <b className="text-lg">{moneyC(gold, "GOLD")}</b>{gp > 0 && <> ≈ <b>{moneyC(gold * gp, "USD")}</b></>}</p>
          ) : !hasGold ? (
            <form action={addGoldWallet}><SubmitButton className="btn-gold">+ إضافة محفظة ذهب</SubmitButton></form>
          ) : <p className="text-stone-500">لا ذهب بعد.</p>}
          <p className="text-xs text-stone-500">لشراء ذهب: «تحويل» من محفظة الدولار أو الليرة إلى محفظة الذهب، واكتب كم غراماً اشتريت. وللبيع: تحويل من الذهب إلى محفظة نقود.</p>
          <form action={setGoldPrice} className="flex items-end gap-2">
            <div className="flex-1"><label className="label">سعر الغرام اليوم بالدولار (لحساب القيمة)</label><input name="price" defaultValue={gp || ""} inputMode="decimal" className="input" placeholder="مثال: 95" data-testid="gold-price" /></div>
            <SubmitButton className="btn-ghost">حفظ</SubmitButton>
          </form>
        </div>
      </Section>
      <div className="grid gap-5 lg:grid-cols-2">
        <Section title="تحويل أو تصريف عملة (مثال: صرّفت دولاراً إلى ليرة)">
          <div className="p-5"><TxForm action={addTx} cats={cats()} wallets={activeWallets()} today={today()} init={{ type: "transfer" }} back="/wallets" submit="تحويل" compact /></div>
        </Section>
        <Section title="محفظة جديدة" className="self-start">
          <form action={addWallet} className="space-y-3 p-5">
            <input name="name" required placeholder="الاسم (مثال: حساب البنك التجاري)" className="input" />
            <select name="currency" defaultValue={mainCur()} className="input" data-testid="new-wallet-cur">{Object.entries(CURRENCIES).map(([k, v]) => <option key={k} value={k}>العملة: {v.label} ({v.symbol})</option>)}</select>
            <select name="kind" className="input">{Object.entries(WALLET_KINDS).map(([k, v]) => <option key={k} value={k}>{v.icon} {v.label}</option>)}</select>
            <input name="opening" inputMode="decimal" placeholder="الرصيد الحالي فيها" className="input" />
            <SubmitButton className="btn-primary w-full">إضافة</SubmitButton>
          </form>
        </Section>
      </div>
    </>
  );
}
