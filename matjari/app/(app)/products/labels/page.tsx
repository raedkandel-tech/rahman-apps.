"use client";
import { useSP } from "@/lib/page";
import { all, getStore } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { AutoSubmitSelect } from "@/components/client";
import { PageHeader } from "@/components/ui";
import LabelSheet, { type LabelItem } from "./LabelSheet";

export default function LabelsPage() {
  const searchParams = useSP() as { product?: string; purchase?: string; cat?: string };
  const u = requireUser("products");
  const sp = searchParams;
  const st = getStore(u.store_id);
  let items: LabelItem[] = [];
  const base = "SELECT v.id, p.name, v.size, v.color, v.barcode, v.price, MAX(v.qty,0) AS qty FROM variants v JOIN products p ON p.id = v.product_id";
  if (sp.product) items = all<LabelItem>(`${base} WHERE p.id = ? AND v.store_id = ? AND v.active = 1 ORDER BY v.color, v.id`, Number(sp.product), u.store_id);
  else if (sp.purchase)
    items = all<LabelItem>(`SELECT v.id, p.name, v.size, v.color, v.barcode, v.price, pi.qty FROM purchase_items pi JOIN variants v ON v.id = pi.variant_id JOIN products p ON p.id = v.product_id
                             JOIN purchases pu ON pu.id = pi.purchase_id WHERE pi.purchase_id = ? AND pu.store_id = ?`, Number(sp.purchase), u.store_id);
  else if (sp.cat) items = all<LabelItem>(`${base} WHERE p.category_id = ? AND v.store_id = ? AND v.active = 1 AND p.active = 1 ORDER BY p.name, v.color, v.id`, Number(sp.cat), u.store_id);
  const cats = all<{ id: number; name: string }>("SELECT id, name FROM categories WHERE store_id = ? ORDER BY name", u.store_id);
  return (
    <>
      <PageHeader title="طباعة ملصقات الباركود" subtitle="اختر صنفاً من صفحته، أو فاتورة شراء، أو قسماً كاملاً" />
      <form className="card no-print mb-5 flex flex-wrap items-end gap-3 p-4">
        <div><label className="label">قسم كامل</label>
          <AutoSubmitSelect name="cat" defaultValue={sp.cat ?? ""} className="input"><option value="">اختر القسم</option>{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</AutoSubmitSelect></div>
        <p className="text-xs text-stone-500">أو افتح صفحة أي صنف واضغط «ملصقات باركود».</p>
      </form>
      {items.length > 0 ? <LabelSheet items={items} store={st.name} currency={st.currency_symbol} /> : <div className="card p-10 text-center text-sm text-stone-400">لم يتم اختيار أصناف بعد</div>}
    </>
  );
}
