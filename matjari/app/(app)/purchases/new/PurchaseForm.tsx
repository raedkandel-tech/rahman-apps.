"use client";
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { submitPurchase } from "../actions";

export type PV = { id: number; name: string; size: string | null; color: string | null; barcode: string; cost: number; price: number; qty: number };
type Line = { v: PV; qty: string; cost: string; price: string };
const toNum = (s: string) => {
  const v = parseFloat(String(s).replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/[,،\s]/g, ""));
  return Number.isFinite(v) ? v : 0;
};
const norm = (s: string) => s.toLowerCase().replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي");

export default function PurchaseForm({ variants, suppliers, currency, today, preselect }: { variants: PV[]; suppliers: { id: number; name: string }[]; currency: string; today: string; preselect: number[] }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [lines, setLines] = useState<Line[]>(() => variants.filter((v) => preselect.includes(v.id)).map((v) => ({ v, qty: "", cost: String(v.cost || ""), price: "" })));
  const [supplier, setSupplier] = useState<string>("");
  const [newSupplier, setNewSupplier] = useState("");
  const [inv, setInv] = useState("");
  const [date, setDate] = useState(today);
  const [paid, setPaid] = useState("");
  const [fromDrawer, setFromDrawer] = useState(false);
  const [notes, setNotes] = useState("");
  const [err, setErr] = useState("");
  const [pending, start] = useTransition();

  const results = useMemo(() => {
    const n = norm(q.trim());
    if (!n) return [];
    const words = n.split(/\s+/);
    return variants.filter((v) => words.every((w) => norm(`${v.name} ${v.size ?? ""} ${v.color ?? ""} ${v.barcode}`).includes(w))).slice(0, 30);
  }, [q, variants]);
  const total = lines.reduce((a, l) => a + toNum(l.qty) * toNum(l.cost), 0);

  function add(v: PV) {
    if (!lines.find((l) => l.v.id === v.id)) setLines([...lines, { v, qty: "1", cost: String(v.cost || ""), price: "" }]);
  }
  function addAllOf(name: string) {
    const extra = variants.filter((v) => v.name === name && !lines.find((l) => l.v.id === v.id)).map((v) => ({ v, qty: "", cost: String(v.cost || ""), price: "" }));
    setLines([...lines, ...extra]);
  }
  function upd(id: number, k: "qty" | "cost" | "price", val: string) {
    setLines(lines.map((l) => (l.v.id === id ? { ...l, [k]: val } : l)));
  }
  function save() {
    setErr("");
    start(async () => {
      const r = await submitPurchase({
        supplier_id: supplier ? Number(supplier) : null, new_supplier: newSupplier, supplier_invoice: inv || null, date,
        items: lines.map((l) => ({ variant_id: l.v.id, qty: toNum(l.qty), cost: toNum(l.cost), price: l.price ? toNum(l.price) : null })),
        paid: paid === "" ? total : toNum(paid), from_drawer: fromDrawer, notes: notes || null,
      });
      if (r.error) setErr(r.error);
      else router.push(`/purchases/view?id=${r.id}&ok=${encodeURIComponent("تم حفظ فاتورة الشراء وإضافة الكميات للمخزون")}`);
    });
  }

  return (
    <div className="space-y-5">
      <section className="card grid gap-4 p-5 md:grid-cols-4">
        <div><label className="label">المورد</label>
          <select value={supplier} onChange={(e) => setSupplier(e.target.value)} className="input"><option value="">— اختر —</option>{suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
          {!supplier && <input value={newSupplier} onChange={(e) => setNewSupplier(e.target.value)} placeholder="أو اكتب اسم مورد جديد" className="input mt-2 py-1.5 text-sm" />}</div>
        <div><label className="label">رقم فاتورة المورد</label><input value={inv} onChange={(e) => setInv(e.target.value)} className="input" /></div>
        <div><label className="label">التاريخ</label><input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="input" /></div>
        <div><label className="label">ملاحظات</label><input value={notes} onChange={(e) => setNotes(e.target.value)} className="input" /></div>
      </section>

      <section className="card p-5">
        <label className="label">أضف الأصناف (ابحث بالاسم أو امسح الباركود)</label>
        <input value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => {
          if (e.key === "Enter") { e.preventDefault(); const ex = variants.find((v) => v.barcode === q.trim()) ?? (results.length === 1 ? results[0] : undefined); if (ex) { add(ex); setQ(""); } }
        }} className="input" placeholder="مثال: قميص كتان" />
        {results.length > 0 && (
          <div className="mt-2 max-h-60 overflow-y-auto rounded-xl border border-stone-200">
            {[...new Set(results.map((r) => r.name))].map((name) => (
              <div key={name} className="border-b border-stone-100 p-2 last:border-0">
                <div className="mb-1 flex items-center justify-between"><b className="text-sm">{name}</b><button type="button" onClick={() => { addAllOf(name); setQ(""); }} className="text-xs text-brand-700 hover:underline">إضافة كل المقاسات</button></div>
                <div className="flex flex-wrap gap-1">{results.filter((r) => r.name === name).map((v) => (
                  <button key={v.id} type="button" onClick={() => add(v)} className="rounded-lg bg-stone-100 px-2 py-1 text-xs hover:bg-brand-100">{[v.size, v.color].filter(Boolean).join(" / ") || "—"} <span className="text-stone-400">({v.qty})</span></button>
                ))}</div>
              </div>
            ))}
          </div>
        )}
        <p className="mt-2 text-xs text-stone-500">صنف جديد غير موجود؟ <a href="/products/new" target="_blank" className="link">أضفه من هنا</a> بكمية صفر، ثم حدّث هذه الصفحة.</p>

        <div className="mt-4 overflow-x-auto">
          <table className="table">
            <thead><tr><th>الصنف</th><th>الحالي</th><th>الكمية</th><th>سعر الشراء للقطعة</th><th>سعر بيع جديد (اختياري)</th><th>المجموع</th><th></th></tr></thead>
            <tbody>
              {lines.length === 0 && <tr><td colSpan={7} className="py-8 text-center text-stone-400">لم تتم إضافة أصناف</td></tr>}
              {lines.map((l) => (
                <tr key={l.v.id}>
                  <td className="font-semibold">{l.v.name}<span className="block text-xs font-normal text-stone-500">{[l.v.size, l.v.color].filter(Boolean).join(" / ")}</span></td>
                  <td className="text-stone-500">{l.v.qty}</td>
                  <td><input value={l.qty} onChange={(e) => upd(l.v.id, "qty", e.target.value)} inputMode="numeric" className="input w-20 py-1" /></td>
                  <td><input value={l.cost} onChange={(e) => upd(l.v.id, "cost", e.target.value)} inputMode="numeric" className="input w-28 py-1" /></td>
                  <td><input value={l.price} onChange={(e) => upd(l.v.id, "price", e.target.value)} inputMode="numeric" placeholder={String(l.v.price)} className="input w-28 py-1" /></td>
                  <td className="font-semibold tabular-nums">{(toNum(l.qty) * toNum(l.cost)).toLocaleString("en-US")}</td>
                  <td><button type="button" onClick={() => setLines(lines.filter((x) => x.v.id !== l.v.id))} className="text-red-500">✕</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card grid items-end gap-4 p-5 md:grid-cols-4">
        <div><p className="label">إجمالي الفاتورة</p><p className="text-2xl font-extrabold text-brand-900">{total.toLocaleString("en-US")} {currency}</p></div>
        <div><label className="label">المدفوع للمورد الآن</label><input value={paid} onChange={(e) => setPaid(e.target.value)} inputMode="numeric" placeholder={`${total} (كامل)`} className="input" />
          {paid !== "" && toNum(paid) < total && <p className="mt-1 text-xs text-amber-700">المتبقي {(total - toNum(paid)).toLocaleString("en-US")} يُسجَّل ديناً للمورد</p>}</div>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={fromDrawer} onChange={(e) => setFromDrawer(e.target.checked)} /> الدفع من درج الكاشير</label>
        <button type="button" onClick={save} disabled={pending || !lines.length} className="btn-gold py-3">{pending ? "جارٍ الحفظ..." : "حفظ فاتورة الشراء"}</button>
      </section>
      {err && <div className="rounded-xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">{err}</div>}
    </div>
  );
}
