"use client";
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createProduct } from "../actions";

const toNum = (s: string) => {
  const v = parseFloat(s.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/[,،\s]/g, ""));
  return Number.isFinite(v) ? v : 0;
};
const split = (s: string) => [...new Set(s.split(/[,،]/).map((x) => x.trim()).filter(Boolean))];

export default function NewProductForm({ categories, presets, colors: colorList, currency }: { categories: string[]; presets: Record<string, string>; colors: string[]; currency: string }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [category, setCategory] = useState("");
  const [brand, setBrand] = useState("");
  const [minQty, setMinQty] = useState("");
  const [notes, setNotes] = useState("");
  const [sizes, setSizes] = useState("S, M, L, XL");
  const [colors, setColors] = useState<string[]>([]);
  const [customColor, setCustomColor] = useState("");
  const [price, setPrice] = useState("");
  const [cost, setCost] = useState("");
  const [qty, setQty] = useState<Record<string, string>>({});
  const [err, setErr] = useState("");
  const [pending, start] = useTransition();

  const sizeList = split(sizes);
  const colorRows = colors.length ? colors : [""];
  const sizeCols = sizeList.length ? sizeList : [""];
  const key = (s: string, c: string) => `${s}|${c}`;
  const totalQty = useMemo(() => Object.values(qty).reduce((a, v) => a + toNum(v), 0), [qty]);

  function toggleColor(c: string) {
    setColors((cs) => (cs.includes(c) ? cs.filter((x) => x !== c) : [...cs, c]));
  }
  function fillAll(v: string) {
    const next: Record<string, string> = {};
    for (const c of colorRows) for (const s of sizeCols) next[key(s, c)] = v;
    setQty(next);
  }
  function save() {
    setErr("");
    if (!name.trim()) return setErr("اكتب اسم الصنف");
    if (toNum(price) <= 0) return setErr("اكتب سعر البيع");
    const variants = colorRows.flatMap((c) => sizeCols.map((s) => ({ size: s, color: c, qty: toNum(qty[key(s, c)] ?? ""), price: toNum(price), cost: toNum(cost), barcode: "" })));
    start(async () => {
      const r = await createProduct({ name, category, brand, min_qty: minQty === "" ? null : toNum(minQty), notes, variants });
      if (r.error) setErr(r.error);
      else router.push(`/products/view?id=${r.id}&ok=${encodeURIComponent(`تمت إضافة الصنف (${variants.length} مقاس/لون) — يمكنك طباعة ملصقات الباركود الآن`)}`);
    });
  }

  return (
    <div className="space-y-5">
      <section className="card p-5">
        <h2 className="mb-4 font-bold text-brand-900">١. معلومات الصنف</h2>
        <div className="grid gap-4 md:grid-cols-4">
          <div className="md:col-span-2"><label className="label">اسم الصنف *</label><input value={name} onChange={(e) => setName(e.target.value)} placeholder="مثال: قميص كتان كم طويل" className="input" autoFocus /></div>
          <div><label className="label">القسم</label>
            <input list="cats" placeholder="اختر أو اكتب قسماً" value={category} onChange={(e) => setCategory(e.target.value)} className="input" />
            <datalist id="cats">{categories.map((c) => <option key={c} value={c} />)}</datalist></div>
          <div><label className="label">الماركة / الموديل</label><input value={brand} onChange={(e) => setBrand(e.target.value)} className="input" /></div>
          <div><label className="label">سعر البيع ({currency}) *</label><input value={price} onChange={(e) => setPrice(e.target.value)} inputMode="numeric" className="input font-bold" /></div>
          <div><label className="label">سعر الشراء / التكلفة</label><input value={cost} onChange={(e) => setCost(e.target.value)} inputMode="numeric" className="input" /></div>
          <div><label className="label">تنبيه عند وصول الكمية إلى</label><input value={minQty} onChange={(e) => setMinQty(e.target.value)} inputMode="numeric" placeholder="افتراضي المحل" className="input" /></div>
          <div><label className="label">ملاحظات</label><input value={notes} onChange={(e) => setNotes(e.target.value)} className="input" /></div>
        </div>
        {toNum(price) > 0 && toNum(cost) > 0 && <p className="mt-3 text-sm text-emerald-700">ربح القطعة: {(toNum(price) - toNum(cost)).toLocaleString("en-US")} {currency} ({Math.round(((toNum(price) - toNum(cost)) / toNum(cost)) * 100)}٪)</p>}
      </section>

      <section className="card p-5">
        <h2 className="mb-4 font-bold text-brand-900">٢. المقاسات والألوان</h2>
        <label className="label">المقاسات (افصل بينها بفاصلة)</label>
        <div className="mb-2 flex flex-wrap gap-1.5">
          {Object.entries(presets).map(([k, v]) => (
            <button key={k} type="button" onClick={() => setSizes(v)} className={`rounded-full px-3 py-1 text-xs font-semibold ${sizes === v ? "bg-brand-700 text-white" : "bg-stone-100 text-stone-600 hover:bg-stone-200"}`}>{k}</button>
          ))}
        </div>
        <input value={sizes} onChange={(e) => setSizes(e.target.value)} placeholder="اتركه فارغاً إذا كان الصنف بمقاس واحد" className="input" dir="auto" />
        <label className="label mt-4">الألوان (اختر واحداً أو أكثر، أو اتركها فارغة)</label>
        <div className="flex flex-wrap gap-1.5">
          {[...colorList, ...colors.filter((c) => !colorList.includes(c))].map((c) => (
            <button key={c} type="button" onClick={() => toggleColor(c)} className={`rounded-full px-3 py-1 text-xs font-semibold ${colors.includes(c) ? "bg-gold-500 text-brand-950" : "bg-stone-100 text-stone-600 hover:bg-stone-200"}`}>{c}</button>
          ))}
          <span className="flex gap-1">
            <input value={customColor} onChange={(e) => setCustomColor(e.target.value)} placeholder="لون آخر" className="input w-28 py-1 text-xs" />
            <button type="button" className="btn-ghost btn-sm" onClick={() => { if (customColor.trim()) { toggleColor(customColor.trim()); setCustomColor(""); } }}>+</button>
          </span>
        </div>
      </section>

      <section className="card p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-bold text-brand-900">٣. الكميات الموجودة الآن ({colorRows.length * sizeCols.length} نوع — {totalQty} قطعة)</h2>
          <div className="flex items-center gap-2 text-sm"><span className="text-stone-500">تعبئة الكل بـ</span>
            {["0", "1", "2", "3", "5"].map((v) => <button key={v} type="button" onClick={() => fillAll(v)} className="btn-ghost btn-sm w-9">{v}</button>)}</div>
        </div>
        <div className="overflow-x-auto">
          <table className="table">
            <thead><tr><th>اللون \ المقاس</th>{sizeCols.map((s) => <th key={s} className="text-center">{s || "—"}</th>)}</tr></thead>
            <tbody>{colorRows.map((c) => (
              <tr key={c}><td className="font-semibold">{c || "بدون لون"}</td>
                {sizeCols.map((s) => <td key={s} className="text-center"><input value={qty[key(s, c)] ?? ""} onChange={(e) => setQty({ ...qty, [key(s, c)]: e.target.value })} inputMode="numeric" placeholder="0" className="input mx-auto w-16 py-1 text-center" /></td>)}
              </tr>
            ))}</tbody>
          </table>
        </div>
        <p className="mt-3 text-xs text-stone-500">يُنشأ باركود تلقائي لكل مقاس/لون. إن كانت القطع عليها باركود من المصنع يمكنك تعديله لاحقاً من صفحة الصنف (امسحه بالقارئ داخل الخانة).</p>
      </section>
      {err && <div className="rounded-xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">{err}</div>}
      <button type="button" onClick={save} disabled={pending} className="btn-gold w-full py-3 text-base">{pending ? "جارٍ الحفظ..." : "حفظ الصنف"}</button>
    </div>
  );
}
