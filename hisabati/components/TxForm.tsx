"use client";
import { useState } from "react";
import { SubmitButton } from "./client";
import { CURRENCIES, curOk } from "@/lib/utils";

type Cat = { id: number; name: string; type: string; icon: string | null };
type Wallet = { id: number; name: string; balance: number; currency?: string };
export type TxInit = { type?: string; amount?: number; to_amount?: number | null; wallet_id?: number | null; to_wallet_id?: number | null; category_id?: number | null; date?: string; note?: string | null; bill_id?: number | null };

const TYPES = [["expense", "➖ صرفت", "bg-red-600"], ["income", "➕ قبضت", "bg-emerald-600"], ["transfer", "⇄ تحويل", "bg-sky-600"]] as const;
const sym = (w?: Wallet) => CURRENCIES[curOk(w?.currency)].symbol;
const fmt = (n: number) => Math.round(n).toLocaleString("en-US");

/** One simple form: amount, then tap a category tile and a wallet. Date and note are tucked away. */
export default function TxForm({ action, cats, wallets, today, init = {}, back, submit = "حفظ", compact: _compact = false }: {
  action: (fd: FormData) => Promise<void>; cats: Cat[]; wallets: Wallet[]; today: string; init?: TxInit; back?: string; submit?: string; compact?: boolean;
}) {
  const [type, setType] = useState(init.type ?? "expense");
  const [wallet, setWallet] = useState<number | undefined>(init.wallet_id ?? wallets[0]?.id);
  // the currency is chosen first; the wallets of that currency follow (a missing one is made on saving)
  const [cur, setCur] = useState(curOk(wallets.find((w) => w.id === (init.wallet_id ?? wallets[0]?.id))?.currency));
  const curWallets = wallets.filter((w) => curOk(w.currency) === cur);
  const pickCur = (c: string) => { setCur(c); setWallet(wallets.find((w) => curOk(w.currency) === c)?.id); };
  const [to, setTo] = useState<number | undefined>(init.to_wallet_id ?? wallets.find((w) => w.id !== (init.wallet_id ?? wallets[0]?.id))?.id);
  const [cat, setCat] = useState<number | null>(init.category_id ?? null);
  const [more, setMore] = useState(!!init.note || (!!init.date && init.date !== today));
  const list = cats.filter((c) => c.type === type);
  const W = wallets.find((w) => w.id === wallet), T = wallets.find((w) => w.id === to);
  const twoCurs = type === "transfer" && !!W && !!T && curOk(W.currency) !== curOk(T.currency);
  const chip = (on: boolean) => `rounded-xl border px-3 py-2 text-sm transition ${on ? "border-brand-600 bg-brand-50 font-bold text-brand-900" : "border-stone-200 bg-white text-stone-600"}`;
  return (
    <form action={action} className="space-y-4" data-testid="tx-form">
      <input type="hidden" name="type" value={type} />
      <input type="hidden" name="wallet_id" value={wallet ?? ""} />
      {type !== "transfer" && !wallet && <input type="hidden" name="new_currency" value={cur} />}
      {type === "transfer" ? <input type="hidden" name="to_wallet_id" value={to ?? ""} /> : <input type="hidden" name="category_id" value={cat ?? ""} />}
      {back && <input type="hidden" name="back" value={back} />}
      {init.bill_id && <input type="hidden" name="bill_id" value={init.bill_id} />}
      <div className="grid grid-cols-3 gap-1 rounded-xl bg-stone-100 p-1">
        {TYPES.map(([k, l, c]) => (
          <button key={k} type="button" data-testid={`type-${k}`} onClick={() => { setType(k); setCat(null); if (k === "transfer" && !wallet) setWallet(wallets[0]?.id); }} className={`rounded-lg px-2 py-2.5 text-sm font-bold transition ${type === k ? `${c} text-white shadow` : "text-stone-600 hover:bg-white"}`}>{l}</button>
        ))}
      </div>
      {type !== "transfer" && (
        <div className="flex gap-2" data-testid="currency">
          {Object.entries(CURRENCIES).map(([k, c]) => (
            <button key={k} type="button" onClick={() => pickCur(k)} data-testid={`cur-${k}`}
              className={`flex-1 rounded-xl border px-2 py-2 text-sm font-bold transition ${cur === k ? "border-brand-600 bg-brand-50 text-brand-900" : "border-stone-200 bg-white text-stone-500"}`}>
              {c.symbol} <span className="font-normal">{c.label}</span>
            </button>
          ))}
        </div>
      )}
      <div className="relative">
        <input name="amount" defaultValue={init.amount ?? ""} inputMode="decimal" required placeholder="0" className="input py-4 text-center text-4xl font-extrabold" data-testid="amount" />
        <span className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-lg text-stone-400">{type === "transfer" ? sym(W) : CURRENCIES[cur].symbol}</span>
      </div>

      {type !== "transfer" && (
        <div>
          <p className="label">{type === "income" ? "من أين؟" : "على ماذا؟"}</p>
          <div className="grid grid-cols-4 gap-2 sm:grid-cols-5">
            {list.map((c) => (
              <button key={c.id} type="button" onClick={() => setCat(cat === c.id ? null : c.id)} data-testid="cat-tile"
                className={`flex flex-col items-center gap-1 rounded-xl border p-2 text-center text-[11px] leading-tight transition ${cat === c.id ? "border-brand-600 bg-brand-50 font-bold text-brand-900 shadow-sm" : "border-stone-200 bg-white text-stone-600 hover:bg-stone-50"}`}>
                <span className="text-2xl">{c.icon ?? "•"}</span>{c.name}
              </button>
            ))}
            <a href={`/categories?type=${type}&back=${encodeURIComponent(`/add?type=${type}`)}`} data-testid="cat-manage"
              className="flex flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-stone-300 p-2 text-center text-[11px] text-stone-500 hover:bg-stone-50">
              <span className="text-2xl">＋</span>بند جديد / تعديل
            </a>
          </div>
        </div>
      )}

      {type !== "transfer" && curWallets.length <= 1 && (
        <p className="text-sm text-stone-500" data-testid="wallet-note">
          {curWallets.length ? <>{type === "income" ? "تدخل إلى" : "تُدفع من"}: <b>{curWallets[0].name}</b></> : <>لا توجد محفظة بـ«{CURRENCIES[cur].label}»، ستُنشأ محفظة «{CURRENCIES[cur].label} نقداً» عند الحفظ.</>}
        </p>
      )}
      {(type !== "transfer" && curWallets.length > 1) || type === "transfer" ? (
        <div>
          <p className="label">{type === "transfer" ? "من" : type === "income" ? "دخلت إلى" : "دفعت من"}</p>
          <div className="flex flex-wrap gap-2">
            {(type === "transfer" ? wallets : curWallets).map((w) => (
              <button key={w.id} type="button" onClick={() => setWallet(w.id)} className={chip(wallet === w.id)} data-testid="wallet-chip">
                {w.name} <span className="text-xs font-normal text-stone-400">{fmt(w.balance)} {sym(w)}</span>
              </button>
            ))}
          </div>
        </div>
      ) : null}
      {type === "transfer" && (
        <div>
          <p className="label">إلى</p>
          <div className="flex flex-wrap gap-2">
            {wallets.filter((w) => w.id !== wallet).map((w) => (
              <button key={w.id} type="button" onClick={() => setTo(w.id)} className={chip(to === w.id)} data-testid="to-chip">
                {w.name} <span className="text-xs font-normal text-stone-400">{sym(w)}</span>
              </button>
            ))}
          </div>
        </div>
      )}
      {twoCurs && (
        <div className="rounded-xl bg-sky-50 p-3">
          <label className="label">{curOk(T!.currency) === "GOLD" ? "كم غراماً اشتريت؟" : curOk(W!.currency) === "GOLD" ? `بعت الذهب: كم قبضت (${CURRENCIES[curOk(T!.currency)].label})؟` : `كم وصل إلى «${T!.name}» (${CURRENCIES[curOk(T!.currency)].label})؟`}</label>
          <input name="to_amount" defaultValue={init.to_amount ?? ""} inputMode="decimal" required placeholder={`بـ${sym(T)}`} className="input text-lg font-bold" data-testid="to-amount" />
          <p className="mt-1 text-xs text-stone-500">{curOk(T!.currency) === "GOLD" ? "مثال: دفعت 300$ واشتريت 3 غرامات." : "مثال: صرّفت 100$ فوصلك 1,300,000 ل.س — اكتب ما وصلك فعلاً."}</p>
        </div>
      )}

      {more ? (
        <div className="grid grid-cols-2 gap-3">
          <div><label className="label">التاريخ</label><input type="date" name="date" defaultValue={init.date ?? today} className="input" /></div>
          <div><label className="label">ملاحظة</label><input name="note" defaultValue={init.note ?? ""} placeholder={type === "expense" ? "مثال: خضار" : ""} className="input" /></div>
        </div>
      ) : (
        <button type="button" onClick={() => setMore(true)} className="text-sm text-brand-700 underline">+ تاريخ آخر أو ملاحظة</button>
      )}
      <SubmitButton className={`w-full py-3 text-base ${type === "expense" ? "btn bg-red-600 text-white hover:bg-red-700" : "btn-primary"}`}>{submit}</SubmitButton>
    </form>
  );
}
