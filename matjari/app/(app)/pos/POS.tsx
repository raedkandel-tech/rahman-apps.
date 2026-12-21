"use client";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { money } from "@/lib/utils";
import { quickCustomer, submitSale } from "./actions";

export type PosVariant = { id: number; barcode: string; size: string | null; color: string | null; price: number; qty: number; name: string; category: string };
type Customer = { id: number; name: string; phone: string | null; balance: number };
type Line = { v: PosVariant; qty: number; price: number };

const norm = (s: string) =>
  s.toLowerCase().replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).trim();
const parseNum = (s: string) => {
  const v = parseFloat(norm(s).replace(/[,،\s]/g, ""));
  return Number.isFinite(v) ? v : 0;
};

export default function POS({
  variants, customers: initialCustomers, currency, canEditPrice, allowNegative, exchange, initialCustomer, shiftInfo,
}: {
  variants: PosVariant[]; customers: Customer[]; currency: string; canEditPrice: boolean; allowNegative: boolean;
  exchange: { id: number; number: string; total: number } | null; initialCustomer: number | null; shiftInfo: string;
}) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("");
  const [cart, setCart] = useState<Line[]>([]);
  const [discount, setDiscount] = useState("");
  const [discountPct, setDiscountPct] = useState(false);
  const [customers, setCustomers] = useState(initialCustomers);
  const [customerId, setCustomerId] = useState<number | null>(initialCustomer);
  const [cash, setCash] = useState("");
  const [other, setOther] = useState("");
  const [notes, setNotes] = useState("");
  const [msg, setMsg] = useState<{ t: "err" | "ok"; s: string } | null>(null);
  const [newCust, setNewCust] = useState<{ name: string; phone: string } | null>(null);
  const [pending, start] = useTransition();
  const searchRef = useRef<HTMLInputElement>(null);
  const M = (n: number) => money(n, currency);

  const cats = useMemo(() => [...new Set(variants.map((v) => v.category).filter(Boolean))], [variants]);
  const results = useMemo(() => {
    const n = norm(q);
    let list = variants;
    if (cat) list = list.filter((v) => v.category === cat);
    if (n) {
      const words = n.split(/\s+/);
      list = list.filter((v) => {
        const hay = norm(`${v.name} ${v.size ?? ""} ${v.color ?? ""} ${v.barcode} ${v.category}`);
        return words.every((w) => hay.includes(w));
      });
    }
    return [...list].sort((a, b) => Number(b.qty > 0) - Number(a.qty > 0)).slice(0, 60);
  }, [q, cat, variants]);

  const subtotal = cart.reduce((a, l) => a + l.qty * l.price, 0);
  const dVal = parseNum(discount);
  const disc = Math.min(subtotal, discountPct ? Math.round((subtotal * dVal) / 100) : dVal);
  const total = subtotal - disc;
  const exch = exchange ? Math.min(exchange.total, total) : 0;
  const afterExch = total - exch;
  const otherPaid = Math.min(parseNum(other), afterExch);
  const dueCash = afterExch - otherPaid;
  const cashGiven = cash === "" ? dueCash : parseNum(cash);
  const change = Math.max(0, cashGiven - dueCash) + (exchange ? Math.max(0, exchange.total - total) : 0);
  const onAccount = Math.max(0, dueCash - cashGiven);
  const cust = customers.find((c) => c.id === customerId) ?? null;

  function add(v: PosVariant) {
    setMsg(null);
    setCart((c) => {
      const i = c.findIndex((l) => l.v.id === v.id);
      const inCart = i >= 0 ? c[i].qty : 0;
      if (!allowNegative && inCart + 1 > v.qty) {
        setMsg({ t: "err", s: `نفدت الكمية: ${v.name} ${[v.size, v.color].filter(Boolean).join(" / ")}` });
        return c;
      }
      if (i >= 0) return c.map((l, j) => (j === i ? { ...l, qty: l.qty + 1 } : l));
      return [...c, { v, qty: 1, price: v.price }];
    });
  }
  function setQty(id: number, qty: number) {
    setCart((c) => c.flatMap((l) => (l.v.id !== id ? [l] : qty <= 0 ? [] : [{ ...l, qty: allowNegative ? qty : Math.min(qty, l.v.qty) }])));
  }
  function onSearchKey(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key !== "Enter") return;
    e.preventDefault();
    const code = q.trim();
    const exact = variants.find((v) => v.barcode === code);
    if (exact) { add(exact); setQ(""); return; }
    if (results.length === 1) { add(results[0]); setQ(""); }
  }
  function reset() {
    setCart([]); setDiscount(""); setCash(""); setOther(""); setNotes(""); setCustomerId(null); setQ("");
    searchRef.current?.focus();
  }
  function pay() {
    if (!cart.length) return;
    if (onAccount > 0 && !customerId) { setMsg({ t: "err", s: `المتبقي ${M(onAccount)} سيُسجَّل ديناً — اختر الزبون أولاً` }); return; }
    start(async () => {
      const r = await submitSale({
        items: cart.map((l) => ({ variant_id: l.v.id, qty: l.qty, price: l.price })),
        discount: disc, customer_id: customerId, paid_cash: cashGiven, paid_other: otherPaid,
        exchange_return_id: exchange?.id ?? null, notes: notes || null,
      });
      if (r.error) { setMsg({ t: "err", s: r.error }); return; }
      router.push(`/receipt/view?id=${r.ok}&auto=1&back=pos`);
    });
  }
  async function saveCustomer() {
    if (!newCust) return;
    const r = await quickCustomer(newCust.name, newCust.phone);
    if (r.error) { setMsg({ t: "err", s: r.error }); return; }
    if (!customers.find((c) => c.id === r.id)) setCustomers((cs) => [...cs, { id: r.id!, name: newCust.name, phone: newCust.phone || null, balance: 0 }]);
    setCustomerId(r.id!);
    setNewCust(null);
  }

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key === "F2") { e.preventDefault(); searchRef.current?.focus(); }
      if (e.key === "F9") { e.preventDefault(); pay(); }
      if (e.key === "Escape" && document.activeElement === searchRef.current) setQ("");
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  });

  // phone: hide the floating "invoice" bar while the cart itself is on screen (it would cover the pay button)
  const [cartOnScreen, setCartOnScreen] = useState(false);
  useEffect(() => {
    const el = document.getElementById("cart");
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => setCartOnScreen(e.isIntersecting));
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <div className="grid gap-5 pb-20 xl:grid-cols-[1fr_420px] xl:pb-0">
      {/* products */}
      <div className="min-w-0">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-xl font-bold text-brand-900">الكاشير</h1>
          <span className="text-xs text-stone-500">{shiftInfo}</span>
        </div>
        <div className="card p-3">
          <div className="relative">
            <svg className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-stone-400" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="7" /><path d="m21 21-4.3-4.3" /></svg>
            <input
              ref={searchRef} autoFocus value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={onSearchKey}
              placeholder="ابحث بالاسم أو المقاس أو اللون — أو امسح الباركود (F2)"
              className="input py-3 pr-11 text-base"
            />
          </div>
          {cats.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {["", ...cats].map((c) => (
                <button key={c || "all"} type="button" onClick={() => setCat(c)}
                  className={`rounded-full px-3 py-1 text-xs font-semibold ${cat === c ? "bg-brand-700 text-white" : "bg-stone-100 text-stone-600 hover:bg-stone-200"}`}>
                  {c || "الكل"}
                </button>
              ))}
            </div>
          )}
        </div>
        {msg && (
          <div className={`mt-3 rounded-xl px-4 py-3 text-sm font-semibold ${msg.t === "err" ? "bg-red-50 text-red-700" : "bg-emerald-50 text-emerald-800"}`}>{msg.s}</div>
        )}
        <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
          {results.map((v) => {
            const out = v.qty <= 0;
            return (
              <button key={v.id} type="button" onClick={() => add(v)} disabled={out && !allowNegative}
                className={`card p-3 text-right transition hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-md disabled:cursor-not-allowed disabled:opacity-45`}>
                <p className="line-clamp-2 text-sm leading-snug font-bold text-stone-800">{v.name}</p>
                <p className="mt-1 text-xs text-stone-500">{[v.size, v.color].filter(Boolean).join(" · ") || "—"}</p>
                <div className="mt-2 flex items-end justify-between gap-1">
                  <span className="text-sm font-bold whitespace-nowrap text-brand-700 tabular-nums">{M(v.price)}</span>
                  <span className={`shrink-0 rounded-md px-1.5 py-0.5 text-[11px] font-semibold whitespace-nowrap ${out ? "bg-red-50 text-red-600" : v.qty <= 2 ? "bg-amber-50 text-amber-700" : "bg-stone-100 text-stone-500"}`}>
                    {out ? "نفد" : `${v.qty} قطعة`}
                  </span>
                </div>
              </button>
            );
          })}
          {results.length === 0 && <p className="col-span-full py-10 text-center text-sm text-stone-400">لا توجد أصناف مطابقة</p>}
        </div>
      </div>

      {/* cart */}
      <aside id="cart" className="card flex flex-col self-start scroll-mt-4 xl:sticky xl:top-6">
        <div className="flex items-center justify-between border-b border-stone-100 px-4 py-3">
          <h2 className="font-bold text-brand-900">الفاتورة {cart.length > 0 && <span className="text-sm text-stone-400">({cart.reduce((a, l) => a + l.qty, 0)} قطعة)</span>}</h2>
          {cart.length > 0 && <button type="button" onClick={reset} className="text-xs text-red-600 hover:underline">تفريغ</button>}
        </div>
        {exchange && (
          <div className="mx-4 mt-3 rounded-xl bg-sky-50 px-3 py-2 text-sm text-sky-800">
            🔄 استبدال: رصيد مرتجع {exchange.number} بقيمة <b>{M(exchange.total)}</b> يُخصم من هذه الفاتورة
          </div>
        )}
        <div className="max-h-[38vh] min-h-24 overflow-y-auto px-4 py-2">
          {cart.length === 0 && <p className="py-8 text-center text-sm text-stone-400">اضغط على صنف أو امسح الباركود لإضافته</p>}
          {cart.map((l) => (
            <div key={l.v.id} className="flex items-center gap-2 border-b border-stone-100 py-2.5 last:border-0">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">{l.v.name}</p>
                <p className="text-xs text-stone-500">{[l.v.size, l.v.color].filter(Boolean).join(" · ")}</p>
                {canEditPrice ? (
                  <input value={l.price} inputMode="numeric" onChange={(e) => setCart((c) => c.map((x) => (x.v.id === l.v.id ? { ...x, price: parseNum(e.target.value) } : x)))}
                    className="mt-1 w-24 rounded-md border border-stone-200 px-1.5 py-0.5 text-xs tabular-nums" title="السعر" />
                ) : <p className="text-xs text-stone-500 tabular-nums">{M(l.price)}</p>}
              </div>
              <div className="flex items-center rounded-lg border border-stone-200">
                <button type="button" onClick={() => setQty(l.v.id, l.qty + 1)} className="px-2.5 py-1 text-lg leading-none text-brand-700">+</button>
                <span className="w-7 text-center text-sm font-bold tabular-nums">{l.qty}</span>
                <button type="button" onClick={() => setQty(l.v.id, l.qty - 1)} className="px-2.5 py-1 text-lg leading-none text-stone-500">−</button>
              </div>
              <span className="w-24 text-left text-sm font-bold tabular-nums">{M(l.qty * l.price)}</span>
            </div>
          ))}
        </div>

        <div className="space-y-3 border-t border-stone-100 bg-paper/60 px-4 py-3 text-sm">
          <div className="flex justify-between"><span className="text-stone-500">المجموع</span><span className="font-semibold tabular-nums">{M(subtotal)}</span></div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-stone-500">الخصم</span>
            <div className="flex items-center gap-1">
              <input value={discount} onChange={(e) => setDiscount(e.target.value)} inputMode="numeric" placeholder="0" className="input w-24 py-1 text-left tabular-nums" />
              <button type="button" onClick={() => setDiscountPct((p) => !p)} className="btn-ghost btn-sm w-12">{discountPct ? "%" : currency}</button>
            </div>
          </div>
          {exchange && <div className="flex justify-between text-sky-700"><span>رصيد الاستبدال</span><span className="tabular-nums">− {M(exch)}</span></div>}
          <div className="flex items-center justify-between rounded-xl bg-brand-900 px-4 py-3 text-white">
            <span className="font-semibold">المطلوب</span><span className="text-2xl font-extrabold tabular-nums">{M(afterExch)}</span>
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between"><label className="label mb-0">الزبون {onAccount > 0 && <span className="text-red-600">(مطلوب للدين)</span>}</label>
              <button type="button" onClick={() => setNewCust(newCust ? null : { name: "", phone: "" })} className="text-xs font-semibold text-brand-700 hover:underline">+ زبون جديد</button></div>
            {newCust ? (
              <div className="flex gap-1.5">
                <input value={newCust.name} onChange={(e) => setNewCust({ ...newCust, name: e.target.value })} placeholder="الاسم" className="input py-1.5" autoFocus />
                <input value={newCust.phone} onChange={(e) => setNewCust({ ...newCust, phone: e.target.value })} placeholder="الهاتف" dir="ltr" className="input py-1.5" />
                <button type="button" onClick={saveCustomer} className="btn-primary btn-sm">حفظ</button>
              </div>
            ) : (
              <select value={customerId ?? ""} onChange={(e) => setCustomerId(e.target.value ? Number(e.target.value) : null)} className="input py-1.5">
                <option value="">زبون نقدي (بدون اسم)</option>
                {customers.map((c) => <option key={c.id} value={c.id}>{c.name}{c.phone ? ` — ${c.phone}` : ""}{c.balance > 0 ? ` (عليه ${money(c.balance, currency).replace(/[\u2066-\u2069]/g, "")})` : ""}</option>)}
              </select>
            )}
            {cust && cust.balance > 0 && <p className="mt-1 text-xs text-amber-700">رصيد سابق على الزبون: {M(cust.balance)}</p>}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div><label className="label">نقداً (المستلم)</label><input value={cash} onChange={(e) => setCash(e.target.value)} inputMode="numeric" placeholder={String(Math.max(0, dueCash))} className="input py-1.5 tabular-nums" /></div>
            <div><label className="label">شام كاش / بطاقة</label><input value={other} onChange={(e) => setOther(e.target.value)} inputMode="numeric" placeholder="0" className="input py-1.5 tabular-nums" /></div>
          </div>
          <div className="flex gap-1.5">
            {[{ l: "المبلغ كامل", v: "" }, { l: "كله دين", v: "0" }].map((b) => (
              <button key={b.l} type="button" onClick={() => { setCash(b.v); if (b.v === "0") setOther(""); }} className="btn-ghost btn-sm flex-1">{b.l}</button>
            ))}
            <button type="button" onClick={() => { setOther(String(afterExch)); setCash("0"); }} className="btn-ghost btn-sm flex-1">كله شام كاش</button>
          </div>
          {change > 0 && <div className="flex justify-between rounded-lg bg-emerald-50 px-3 py-2 font-bold text-emerald-800"><span>الباقي للزبون</span><span className="tabular-nums">{M(change)}</span></div>}
          {onAccount > 0 && <div className="flex justify-between rounded-lg bg-amber-50 px-3 py-2 font-bold text-amber-800"><span>يُسجَّل ديناً على الزبون</span><span className="tabular-nums">{M(onAccount)}</span></div>}
          <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="ملاحظة على الفاتورة (اختياري)" className="input py-1.5 text-xs" />
          <button type="button" onClick={pay} disabled={!cart.length || pending} className="btn-gold w-full py-3.5 text-base">
            {pending ? "جارٍ الحفظ..." : "إتمام البيع وطباعة الإيصال (F9)"}
          </button>
        </div>
      </aside>
      {cart.length > 0 && !cartOnScreen && (
        <a href="#cart" className="fixed inset-x-3 bottom-3 z-40 flex items-center justify-between rounded-2xl bg-brand-900 px-5 py-3.5 text-white shadow-xl xl:hidden">
          <span className="font-semibold">الفاتورة ({cart.reduce((a, l) => a + l.qty, 0)} قطعة) ↓</span>
          <span className="text-lg font-extrabold tabular-nums">{M(afterExch)}</span>
        </a>
      )}
    </div>
  );
}
