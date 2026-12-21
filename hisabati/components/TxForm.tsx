"use client";
import { useState } from "react";
import { SubmitButton } from "./client";

type Cat = { id: number; name: string; type: string; icon: string | null };
type Wallet = { id: number; name: string; balance: number };
export type TxInit = { type?: string; amount?: number; wallet_id?: number | null; to_wallet_id?: number | null; category_id?: number | null; date?: string; note?: string | null; bill_id?: number | null };

const TYPES = [["expense", "مصروف", "bg-red-600"], ["income", "دخل", "bg-emerald-600"], ["transfer", "تحويل بين المحافظ", "bg-sky-600"]] as const;

export default function TxForm({ action, cats, wallets, today, init = {}, back, submit = "حفظ", compact = false }: {
  action: (fd: FormData) => Promise<void>; cats: Cat[]; wallets: Wallet[]; today: string; init?: TxInit; back?: string; submit?: string; compact?: boolean;
}) {
  const [type, setType] = useState(init.type ?? "expense");
  const list = cats.filter((c) => c.type === type);
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="type" value={type} />
      {back && <input type="hidden" name="back" value={back} />}
      {init.bill_id && <input type="hidden" name="bill_id" value={init.bill_id} />}
      <div className="grid grid-cols-3 gap-1 rounded-xl bg-stone-100 p-1">
        {TYPES.map(([k, l, c]) => (
          <button key={k} type="button" onClick={() => setType(k)} className={`rounded-lg px-2 py-2 text-xs font-bold transition sm:text-sm ${type === k ? `${c} text-white shadow` : "text-stone-600 hover:bg-white"}`}>{l}</button>
        ))}
      </div>
      <input name="amount" defaultValue={init.amount ?? ""} inputMode="decimal" required placeholder="المبلغ" className="input text-center text-2xl font-extrabold" autoFocus={!compact} />
      <div className={`grid gap-3 ${compact ? "" : "sm:grid-cols-2"}`}>
        <div>
          <label className="label">{type === "income" ? "إلى محفظة" : "من محفظة"}</label>
          <select name="wallet_id" defaultValue={init.wallet_id ?? wallets[0]?.id} className="input">
            {wallets.map((w) => <option key={w.id} value={w.id}>{w.name} ({Math.round(w.balance).toLocaleString("en-US")})</option>)}
          </select>
        </div>
        {type === "transfer" ? (
          <div>
            <label className="label">إلى محفظة</label>
            <select name="to_wallet_id" defaultValue={init.to_wallet_id ?? wallets[1]?.id} className="input">
              {wallets.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
            </select>
          </div>
        ) : (
          <div>
            <label className="label">البند</label>
            <select name="category_id" defaultValue={init.category_id ?? ""} className="input" key={type}>
              <option value="">— بدون —</option>
              {list.map((c) => <option key={c.id} value={c.id}>{c.icon} {c.name}</option>)}
            </select>
          </div>
        )}
        <div><label className="label">التاريخ</label><input type="date" name="date" defaultValue={init.date ?? today} className="input" /></div>
        <div><label className="label">ملاحظة</label><input name="note" defaultValue={init.note ?? ""} placeholder={type === "expense" ? "مثال: خضار من السوق" : ""} className="input" /></div>
      </div>
      <SubmitButton className={`w-full py-2.5 ${type === "income" ? "btn-primary" : type === "expense" ? "btn bg-red-600 text-white hover:bg-red-700" : "btn-primary"}`}>{submit}</SubmitButton>
    </form>
  );
}
