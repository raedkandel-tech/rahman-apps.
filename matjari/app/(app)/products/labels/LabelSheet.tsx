"use client";
import { useEffect, useRef, useState } from "react";
import JsBarcode from "jsbarcode";

export type LabelItem = { id: number; name: string; size: string | null; color: string | null; barcode: string; price: number; qty: number };

function Barcode({ value }: { value: string }) {
  const ref = useRef<SVGSVGElement>(null);
  useEffect(() => {
    if (!ref.current) return;
    try {
      JsBarcode(ref.current, value, { format: "CODE128", width: 1.4, height: 34, fontSize: 11, margin: 0, displayValue: true });
    } catch {}
  }, [value]);
  return <svg ref={ref} className="mx-auto max-w-full" />;
}

export default function LabelSheet({ items, store, currency, showPrice: sp0 = true }: { items: LabelItem[]; store: string; currency: string; showPrice?: boolean }) {
  const [copies, setCopies] = useState<Record<number, number>>(() => Object.fromEntries(items.map((i) => [i.id, Math.max(1, i.qty)])));
  const [showPrice, setShowPrice] = useState(sp0);
  const [cols, setCols] = useState(4);
  const list = items.flatMap((i) => Array.from({ length: copies[i.id] ?? 0 }, (_, k) => ({ ...i, k })));
  return (
    <>
      <div className="card no-print mb-5 p-5">
        <div className="mb-3 flex flex-wrap items-center gap-4 text-sm">
          <label className="flex items-center gap-2"><input type="checkbox" checked={showPrice} onChange={(e) => setShowPrice(e.target.checked)} /> إظهار السعر</label>
          <label className="flex items-center gap-2">عدد الأعمدة <select value={cols} onChange={(e) => setCols(Number(e.target.value))} className="input w-20 py-1">{[2, 3, 4, 5].map((n) => <option key={n}>{n}</option>)}</select></label>
          <button type="button" className="btn-ghost btn-sm" onClick={() => setCopies(Object.fromEntries(items.map((i) => [i.id, 1])))}>نسخة واحدة لكل نوع</button>
          <button type="button" className="btn-ghost btn-sm" onClick={() => setCopies(Object.fromEntries(items.map((i) => [i.id, Math.max(0, i.qty)])))}>حسب الكمية</button>
          <span className="text-stone-500">المجموع: {list.length} ملصق</span>
          <button type="button" className="btn-primary mr-auto" onClick={() => window.print()}>طباعة الملصقات</button>
        </div>
        <div className="max-h-64 overflow-y-auto">
          <table className="table">
            <thead><tr><th>الصنف</th><th>المقاس/اللون</th><th>الباركود</th><th>عدد النسخ</th></tr></thead>
            <tbody>{items.map((i) => (
              <tr key={i.id}><td>{i.name}</td><td>{[i.size, i.color].filter(Boolean).join(" / ") || "—"}</td><td className="font-mono text-xs" dir="ltr">{i.barcode}</td>
                <td><input type="number" min={0} value={copies[i.id] ?? 0} onChange={(e) => setCopies({ ...copies, [i.id]: Math.max(0, Number(e.target.value)) })} className="input w-20 py-1" /></td></tr>
            ))}</tbody>
          </table>
        </div>
        <p className="mt-3 text-xs text-stone-500">تُطبع على ورق A4 لاصق أو على طابعة ملصقات. القارئ (الباركود سكانر) يقرأ هذه الرموز مباشرة في شاشة الكاشير.</p>
      </div>
      <div className="label-sheet grid gap-1.5 bg-white p-2" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
        {list.map((l) => (
          <div key={`${l.id}-${l.k}`} className="break-inside-avoid rounded border border-dashed border-stone-300 p-1.5 text-center text-[10px] leading-tight text-black print:border-stone-400">
            <p className="truncate font-bold">{store}</p>
            <p className="truncate">{l.name}{(l.size || l.color) && ` — ${[l.size, l.color].filter(Boolean).join(" / ")}`}</p>
            <Barcode value={l.barcode} />
            {showPrice && <p className="text-[12px] font-extrabold">{l.price.toLocaleString("en-US")} {currency}</p>}
          </div>
        ))}
      </div>
    </>
  );
}
