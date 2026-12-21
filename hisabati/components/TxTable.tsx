import Link from "next/link";
import type { TxRow } from "@/lib/data";
import { dateLabel, money } from "@/lib/utils";

export default function TxTable({ rows, sym, dec, showWallet = true }: { rows: TxRow[]; sym: string; dec: number; showWallet?: boolean }) {
  return (
    <div className="overflow-x-auto">
      <table className="table">
        <thead><tr><th>التاريخ</th><th>البيان</th>{showWallet && <th>المحفظة</th>}<th className="text-left">المبلغ</th></tr></thead>
        <tbody>{rows.map((t) => {
          const sign = t.type === "income" || t.type === "debt_in" ? "+" : t.type === "transfer" ? "" : "−";
          const color = t.type === "income" ? "text-emerald-700" : t.type === "expense" ? "text-red-600" : t.type === "transfer" ? "text-sky-700" : "text-amber-700";
          const title = t.debt_id
            ? `${t.type === "debt_out" ? "دين/تسديد إلى" : "دين/تحصيل من"} ${t.person}`
            : t.type === "transfer" ? `تحويل إلى ${t.to_wallet}` : `${t.icon ?? ""} ${t.category ?? (t.type === "income" ? "دخل" : "مصروف")}`;
          return (
            <tr key={t.id}>
              <td className="whitespace-nowrap text-stone-500">{dateLabel(t.date)}</td>
              <td><Link href={t.debt_id ? `/debts/view?id=${t.debt_id}` : `/transactions/view?id=${t.id}`} className="font-semibold hover:text-brand-700">{title}</Link>{t.note && <span className="block text-xs text-stone-500">{t.note}</span>}</td>
              {showWallet && <td className="text-stone-500">{t.wallet}</td>}
              <td className={`text-left font-bold whitespace-nowrap tabular-nums ${color}`}>{sign} {money(t.amount, sym, dec)}</td>
            </tr>
          );
        })}</tbody>
      </table>
    </div>
  );
}
