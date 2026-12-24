"use client";
import { useSP, usePageParams } from "@/lib/page";
import { notFound } from "@/lib/nav";
import { all, walletBalances } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { Flash, PageHeader, Section, Stat } from "@/components/ui";
import { SubmitButton } from "@/components/client";
import { CURRENCIES, WALLET_KINDS, dateLabel, moneyC } from "@/lib/utils";
import { reconcile, updateWallet } from "../actions";

export default function WalletPage() {
  const searchParams = useSP() as { ok?: string };
  const params = usePageParams();
  requireUser();
  const { id } = params;
  const sp = searchParams;
  const w = walletBalances().find((x) => x.id === Number(id));
  if (!w) notFound();
  const M = (n: number) => moneyC(n, w.currency);
  const rows = all<{ id: number; date: string; type: string; amount: number; to_amount: number | null; note: string | null; wallet_id: number; to_wallet_id: number | null; cat: string | null; icon: string | null; other: string | null; person: string | null }>(
    `SELECT t.*, c.name AS cat, c.icon, CASE WHEN t.wallet_id = ? THEN w2.name ELSE w1.name END AS other, d.person
       FROM transactions t LEFT JOIN categories c ON c.id = t.category_id LEFT JOIN wallets w1 ON w1.id = t.wallet_id LEFT JOIN wallets w2 ON w2.id = t.to_wallet_id LEFT JOIN debts d ON d.id = t.debt_id
      WHERE t.wallet_id = ? OR t.to_wallet_id = ? ORDER BY t.date, t.id`, w.id, w.id, w.id);
  let bal = w.opening_balance;
  const ledger = rows.map((t) => {
    const into = t.type === "income" || t.type === "debt_in" || (t.type === "transfer" && t.to_wallet_id === w.id);
    // money that arrived from another currency is counted in this wallet's currency
    const amount = t.type === "transfer" && into && t.to_amount != null ? t.to_amount : t.amount;
    bal += into ? amount : -amount;
    const label = t.type === "transfer" ? (into ? `تحويل من ${t.other}` : `تحويل إلى ${t.other}`) : t.person ? `دين — ${t.person}` : `${t.icon ?? ""} ${t.cat ?? (into ? "دخل" : "مصروف")}`;
    return { ...t, amount, into, bal, label };
  }).reverse();
  const inSum = ledger.filter((l) => l.into).reduce((a, l) => a + l.amount, 0), outSum = ledger.filter((l) => !l.into).reduce((a, l) => a + l.amount, 0);
  return (
    <>
      <PageHeader title={`${WALLET_KINDS[w.kind]?.icon ?? ""} ${w.name}`} subtitle={WALLET_KINDS[w.kind]?.label} />
      <Flash msg={sp.ok} />
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="الرصيد الحالي" value={M(w.balance)} tone="gold" />
        <Stat label="الرصيد الافتتاحي" value={M(w.opening_balance)} />
        <Stat label="مجموع الداخل" value={M(inSum)} tone="blue" />
        <Stat label="مجموع الخارج" value={M(outSum)} tone="red" />
      </div>
      <div className="grid gap-5 xl:grid-cols-[1fr_320px]">
        <Section title="كشف المحفظة">
          <div className="overflow-x-auto"><table className="table">
            <thead><tr><th>التاريخ</th><th>البيان</th><th>داخل</th><th>خارج</th><th>الرصيد</th></tr></thead>
            <tbody>{ledger.map((t) => (
              <tr key={t.id}><td className="text-stone-500">{dateLabel(t.date)}</td><td>{t.label}{t.note && <span className="block text-xs text-stone-500">{t.note}</span>}</td>
                <td className="text-emerald-700">{t.into ? M(t.amount) : ""}</td><td className="text-red-600">{t.into ? "" : M(t.amount)}</td><td className="font-semibold">{M(t.bal)}</td></tr>
            ))}</tbody>
          </table></div>
        </Section>
        <div className="space-y-5">
          <Section title="مطابقة الرصيد (جرد)">
            <form action={reconcile.bind(null, w.id, w.balance)} className="space-y-3 p-5 text-sm">
              <p className="text-stone-600">عُدّ المبلغ الحقيقي في هذه المحفظة. الفرق يُسجّل تلقائياً كـ«تسوية».</p>
              <input name="real" inputMode="decimal" required placeholder={`حسب البرنامج: ${Math.round(w.balance)}`} className="input" />
              <SubmitButton className="btn-ghost w-full">مطابقة</SubmitButton>
            </form>
          </Section>
          <Section title="تعديل المحفظة">
            <form action={updateWallet.bind(null, w.id)} className="space-y-3 p-5 text-sm">
              <input name="name" defaultValue={w.name} className="input" />
              <select name="kind" defaultValue={w.kind} className="input">{Object.entries(WALLET_KINDS).map(([k, v]) => <option key={k} value={k}>{v.icon} {v.label}</option>)}</select>
              <select name="currency" defaultValue={w.currency} className="input">{Object.entries(CURRENCIES).map(([k, v]) => <option key={k} value={k}>العملة: {v.label}</option>)}</select>
              <label className="label">الرصيد الافتتاحي</label>
              <input name="opening" defaultValue={w.opening_balance} inputMode="decimal" className="input" />
              <label className="flex items-center gap-2"><input type="checkbox" name="active" defaultChecked={!!w.active} /> محفظة فعالة</label>
              <SubmitButton className="btn-ghost w-full">حفظ</SubmitButton>
            </form>
          </Section>
        </div>
      </div>
    </>
  );
}
