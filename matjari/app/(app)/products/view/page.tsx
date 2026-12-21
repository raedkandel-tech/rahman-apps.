"use client";
import { useSP, usePageParams } from "@/lib/page";
import Link from "next/link";
import { notFound } from "@/lib/nav";
import { all, get, getStore } from "@/lib/db";
import { can, requireUser } from "@/lib/auth";
import { Badge, Flash, PageHeader, Section, Stat, StatusBadge, TableWrap } from "@/components/ui";
import { ConfirmButton, SubmitButton } from "@/components/client";
import { MOVE_REASON, dateTimeLabel, money, variantLabel } from "@/lib/utils";
import { I } from "@/components/icons";
import { addVariant, adjustStock, deleteProduct, setAllPrices, updateProduct, updateVariants } from "../actions";

export default function ProductPage() {
  const searchParams = useSP() as { ok?: string; err?: string };
  const params = usePageParams();
  const u = requireUser("products");
  const { id } = params;
  const sp = searchParams;
  const st = getStore(u.store_id);
  const M = (n: number) => money(n, st.currency_symbol, st.decimals);
  const p = get<{ id: number; name: string; brand: string | null; category: string | null; min_qty: number | null; notes: string | null; active: number; created_at: string }>(
    "SELECT p.*, c.name AS category FROM products p LEFT JOIN categories c ON c.id = p.category_id WHERE p.id = ? AND p.store_id = ?", Number(id), u.store_id);
  if (!p) notFound();
  const seeCost = can(u, "see_cost");
  const edit = can(u, "products_edit");
  const vs = all<{ id: number; size: string | null; color: string | null; barcode: string; price: number; cost: number; qty: number; active: number; sold: number }>(
    `SELECT v.*, (SELECT COALESCE(SUM(qty - returned_qty),0) FROM sale_items WHERE variant_id = v.id) AS sold FROM variants v WHERE v.product_id = ? ORDER BY v.color, v.id`, p.id);
  const minQ = p.min_qty ?? st.low_stock_default;
  const moves = all<{ id: number; date: string; change: number; reason: string; note: string | null; size: string | null; color: string | null; user: string | null }>(
    `SELECT m.id, m.date, m.change, m.reason, m.note, v.size, v.color, u.name AS user FROM stock_moves m JOIN variants v ON v.id = m.variant_id LEFT JOIN users u ON u.id = m.user_id
      WHERE v.product_id = ? ORDER BY m.id DESC LIMIT 60`, p.id);
  const cats = all<{ name: string }>("SELECT name FROM categories WHERE store_id = ? ORDER BY name", u.store_id);
  const qty = vs.reduce((a, v) => a + v.qty, 0), sold = vs.reduce((a, v) => a + v.sold, 0);

  // size × colour grid of quantities
  const sizes = [...new Set(vs.map((v) => v.size ?? ""))];
  const colors = [...new Set(vs.map((v) => v.color ?? ""))];

  return (
    <>
      <PageHeader title={p.name} subtitle={[p.category, p.brand, !p.active && "موقوف"].filter(Boolean).join(" · ")}
        actions={<>
          <Link href={`/products/labels?product=${p.id}`} className="btn-ghost">{I.barcode} ملصقات باركود</Link>
          {can(u, "purchases") && <Link href={`/purchases/new?product=${p.id}`} className="btn-ghost">{I.cart} شراء كمية</Link>}
        </>} />
      <Flash msg={sp.ok} />
      {sp.err && <div className="mb-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{sp.err}</div>}
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="الكمية الحالية" value={qty} hint={`${vs.length} مقاس/لون`} />
        <Stat label="المباع (صافي)" value={sold} tone="blue" />
        <Stat label="سعر البيع" value={M(vs[0]?.price ?? 0)} tone="gold" />
        {seeCost && <Stat label="قيمة المخزون (تكلفة)" value={M(vs.reduce((a, v) => a + Math.max(0, v.qty) * v.cost, 0))} />}
      </div>

      <Section title="الكميات حسب المقاس واللون" className="mb-5">
        <div className="overflow-x-auto p-4">
          <table className="table">
            <thead><tr><th>اللون \ المقاس</th>{sizes.map((s) => <th key={s} className="text-center">{s || "—"}</th>)}<th className="text-center">المجموع</th></tr></thead>
            <tbody>{colors.map((c) => {
              const row = vs.filter((v) => (v.color ?? "") === c);
              return (
                <tr key={c}><td className="font-semibold">{c || "—"}</td>
                  {sizes.map((s) => {
                    const v = row.find((x) => (x.size ?? "") === s);
                    if (!v) return <td key={s} className="text-center text-stone-300">·</td>;
                    const tone = v.qty <= 0 ? "bg-red-50 text-red-700" : v.qty <= minQ ? "bg-amber-50 text-amber-800" : "bg-emerald-50 text-emerald-800";
                    return <td key={s} className="text-center"><span className={`inline-block min-w-10 rounded-lg px-2 py-1 font-bold ${tone}`}>{v.qty}</span></td>;
                  })}
                  <td className="text-center font-bold">{row.reduce((a, v) => a + v.qty, 0)}</td></tr>
              );
            })}</tbody>
          </table>
        </div>
      </Section>

      <Section title="المقاسات والأسعار والباركود" className="mb-5"
        actions={edit && <form action={setAllPrices.bind(null, p.id)} className="flex gap-1.5"><input name="price" inputMode="numeric" placeholder="سعر موحد" className="input w-28 py-1 text-xs" /><SubmitButton className="btn-ghost btn-sm">تطبيق على الكل</SubmitButton></form>}>
        <form action={updateVariants.bind(null, p.id)}>
          <TableWrap>
            <table className="table">
              <thead><tr><th>المقاس</th><th>اللون</th><th>الباركود</th><th>سعر البيع</th>{seeCost && <th>التكلفة (متوسط)</th>}<th>الكمية</th><th>مباع</th>{edit && <th>فعال</th>}</tr></thead>
              <tbody>{vs.map((v) => (
                <tr key={v.id} className={v.active ? "" : "opacity-50"}>
                  {edit ? <>
                    <td><input name={`size_${v.id}`} defaultValue={v.size ?? ""} className="input w-20 py-1" /></td>
                    <td><input name={`color_${v.id}`} defaultValue={v.color ?? ""} className="input w-24 py-1" /></td>
                    <td><input name={`barcode_${v.id}`} defaultValue={v.barcode} className="input w-36 py-1 font-mono text-xs" dir="ltr" /></td>
                    <td><input name={`price_${v.id}`} defaultValue={v.price} inputMode="numeric" className="input w-28 py-1" /></td>
                    {seeCost && <td><input name={`cost_${v.id}`} defaultValue={v.cost} inputMode="numeric" className="input w-28 py-1" /></td>}
                  </> : <>
                    <td>{v.size ?? "—"}</td><td>{v.color ?? "—"}</td><td className="font-mono text-xs" dir="ltr">{v.barcode}</td><td>{M(v.price)}</td>
                  </>}
                  <td className="font-bold">{v.qty <= 0 ? <Badge tone="red">{v.qty}</Badge> : v.qty <= minQ ? <Badge tone="amber">{v.qty}</Badge> : v.qty}</td>
                  <td className="text-stone-500">{v.sold}</td>
                  {edit && <td><input type="checkbox" name={`active_${v.id}`} defaultChecked={!!v.active} /></td>}
                </tr>
              ))}</tbody>
            </table>
          </TableWrap>
          {edit && <div className="border-t border-stone-100 p-4"><SubmitButton>حفظ التعديلات</SubmitButton></div>}
        </form>
      </Section>

      {edit && (
        <div className="mb-5 grid gap-5 lg:grid-cols-3">
          {can(u, "stock_adjust") && (
            <Section title="جرد / تعديل كمية">
              <form action={adjustStock.bind(null, p.id)} className="space-y-3 p-5">
                <select name="variant_id" className="input">{vs.map((v) => <option key={v.id} value={v.id}>{variantLabel(v.size, v.color) || p.name} — الحالي {v.qty}</option>)}</select>
                <div className="flex gap-2">
                  <select name="mode" className="input"><option value="set">الكمية الفعلية (جرد)</option><option value="add">إضافة</option><option value="sub">خصم (تالف/مفقود)</option></select>
                  <input name="value" inputMode="numeric" required className="input w-24" placeholder="0" />
                </div>
                <input name="note" placeholder="ملاحظة" className="input" />
                <SubmitButton className="btn-ghost w-full">تعديل الكمية</SubmitButton>
              </form>
            </Section>
          )}
          <Section title="إضافة مقاس / لون">
            <form action={addVariant.bind(null, p.id)} className="space-y-3 p-5">
              <input name="sizes" placeholder="المقاسات: XL, XXL" className="input" />
              <input name="colors" placeholder="الألوان: أسود، كحلي" className="input" />
              <div className="grid grid-cols-3 gap-2">
                <input name="price" defaultValue={vs[0]?.price} inputMode="numeric" placeholder="سعر البيع" className="input" />
                {seeCost ? <input name="cost" defaultValue={vs[0]?.cost} inputMode="numeric" placeholder="التكلفة" className="input" /> : <span />}
                <input name="qty" inputMode="numeric" placeholder="الكمية" className="input" />
              </div>
              <SubmitButton className="btn-ghost w-full">إضافة</SubmitButton>
            </form>
          </Section>
          <Section title="بيانات الصنف">
            <form action={updateProduct.bind(null, p.id)} className="space-y-3 p-5">
              <input name="name" defaultValue={p.name} required className="input" />
              <input name="category" list="cats" defaultValue={p.category ?? ""} placeholder="القسم" className="input" />
              <datalist id="cats">{cats.map((c) => <option key={c.name} value={c.name} />)}</datalist>
              <div className="grid grid-cols-2 gap-2">
                <input name="brand" defaultValue={p.brand ?? ""} placeholder="الماركة" className="input" />
                <input name="min_qty" defaultValue={p.min_qty ?? ""} placeholder={`حد التنبيه (${st.low_stock_default})`} className="input" />
              </div>
              <input name="notes" defaultValue={p.notes ?? ""} placeholder="ملاحظات" className="input" />
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="active" defaultChecked={!!p.active} /> صنف فعال (يظهر في الكاشير)</label>
              <SubmitButton className="btn-ghost w-full">حفظ</SubmitButton>
            </form>
          </Section>
        </div>
      )}

      <Section title="حركة المخزون (آخر 60 حركة)">
        <TableWrap>
          <table className="table">
            <thead><tr><th>التاريخ</th><th>المقاس/اللون</th><th>الحركة</th><th>الكمية</th><th>البيان</th><th>الموظف</th></tr></thead>
            <tbody>{moves.map((m) => (
              <tr key={m.id}><td className="whitespace-nowrap text-stone-500">{dateTimeLabel(m.date)}</td><td>{variantLabel(m.size, m.color) || "—"}</td>
                <td><StatusBadge map={MOVE_REASON} value={m.reason} /></td>
                <td className={`font-bold ${m.change < 0 ? "text-red-600" : "text-emerald-700"}`} dir="ltr">{m.change > 0 ? "+" : ""}{m.change}</td><td className="text-xs">{m.note}</td><td className="text-stone-500">{m.user}</td></tr>
            ))}</tbody>
          </table>
        </TableWrap>
      </Section>
      {can(u, "delete_docs") && (
        <form action={deleteProduct.bind(null, p.id)} className="mt-6"><ConfirmButton message="حذف الصنف؟ إن كان عليه مبيعات سيتم إيقافه فقط.">حذف الصنف</ConfirmButton></form>
      )}
    </>
  );
}
