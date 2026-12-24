import Link from "next/link";
import type { TxRow } from "@/lib/data";
import { dateLabel, moneyC } from "@/lib/utils";

/** A simple list of movements: what, when, and how much (each in its own currency). */
export default function TxTable({ rows, showWallet = true }: { rows: TxRow[]; sym?: string; dec?: number; showWallet?: boolean }) {
  return (
    <ul className="divide-y divide-stone-100" data-testid="tx-list">
      {rows.map((t) => {
        const sign = t.type === "income" || t.type === "debt_in" ? "+" : t.type === "transfer" ? "" : "−";
        const color = t.type === "income" ? "text-emerald-700" : t.type === "expense" ? "text-red-600" : t.type === "transfer" ? "text-sky-700" : "text-amber-700";
        const icon = t.debt_id ? "🤝" : t.type === "transfer" ? "⇄" : t.icon ?? (t.type === "income" ? "➕" : "➖");
        const title = t.debt_id
          ? `${t.type === "debt_out" ? "دين/تسديد إلى" : "دين/تحصيل من"} ${t.person}`
          : t.type === "transfer" ? `تحويل إلى ${t.to_wallet}` : t.category ?? (t.type === "income" ? "دخل" : "مصروف");
        return (
          <li key={t.id}>
            <Link href={t.debt_id ? `/debts/view?id=${t.debt_id}` : `/transactions/view?id=${t.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-stone-50">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-stone-100 text-xl">{icon}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold text-stone-800">{title}</span>
                <span className="block truncate text-xs text-stone-500">{dateLabel(t.date)}{showWallet && t.wallet ? ` · ${t.wallet}` : ""}{t.note ? ` · ${t.note}` : ""}</span>
              </span>
              <span className={`text-left font-bold whitespace-nowrap tabular-nums ${color}`}>
                {sign} {moneyC(t.amount, t.cur)}
                {t.type === "transfer" && t.to_amount != null && <span className="block text-xs font-normal text-stone-500">← {moneyC(t.to_amount, t.to_cur)}</span>}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
