"use client";
import { useSP } from "@/lib/page";
import { ExcelBar } from "@/components/ExcelTools";
import Link from "next/link";
import { all, getStore } from "@/lib/db";
import { can, requireUser } from "@/lib/auth";
import { Badge, Empty, Flash, PageHeader, Section, Stat, TableWrap } from "@/components/ui";
import { AutoSubmitSelect, SubmitButton } from "@/components/client";
import { money } from "@/lib/utils";
import { I } from "@/components/icons";
import { addCategory } from "./actions";

export default function ProductsPage() {
  const searchParams = useSP() as { q?: string; cat?: string; f?: string; ok?: string };
  const u = requireUser("products");
  const sp = searchParams;
  const st = getStore(u.store_id);
  const M = (n: number) => money(n, st.currency_symbol, st.decimals);
  const seeCost = can(u, "see_cost");
  const edit = can(u, "products_edit");
  const cats = all<{ id: number; name: string; n: number }>(
    "SELECT c.id, c.name, (SELECT COUNT(*) FROM products p WHERE p.category_id = c.id AND p.active = 1) AS n FROM categories c WHERE c.store_id = ? ORDER BY c.name", u.store_id);
  const where = ["p.store_id = ?"];
  const p: (string | number)[] = [u.store_id];
  if (sp.f !== "inactive") where.push("p.active = 1"); else where.push("p.active = 0");
  if (sp.cat) { where.push("p.category_id = ?"); p.push(Number(sp.cat)); }
  if (sp.q) { where.push("(p.name LIKE ? OR p.brand LIKE ? OR EXISTS (SELECT 1 FROM variants x WHERE x.product_id = p.id AND (x.barcode = ? OR x.color LIKE ? OR x.size = ?)))"); p.push(`%${sp.q}%`, `%${sp.q}%`, sp.q, `%${sp.q}%`, sp.q); }
  let rows = all<{ id: number; name: string; brand: string | null; category: string | null; min_qty: number | null; variants: number; qty: number; minp: number; maxp: number; value: number; low: number; out_: number; sizes: string; colors: string }>(
    `SELECT p.id, p.name, p.brand, c.name AS category, p.min_qty, COUNT(v.id) AS variants, COALESCE(SUM(v.qty),0) AS qty,
            MIN(v.price) AS minp, MAX(v.price) AS maxp, COALESCE(SUM(MAX(v.qty,0) * v.cost),0) AS value,
            SUM(CASE WHEN v.qty > 0 AND v.qty <= COALESCE(p.min_qty, ?) THEN 1 ELSE 0 END) AS low,
            SUM(CASE WHEN v.qty <= 0 THEN 1 ELSE 0 END) AS out_,
            GROUP_CONCAT(DISTINCT v.size) AS sizes, GROUP_CONCAT(DISTINCT v.color) AS colors
       FROM products p LEFT JOIN categories c ON c.id = p.category_id LEFT JOIN variants v ON v.product_id = p.id AND v.active = 1
      WHERE ${where.join(" AND ")} GROUP BY p.id ORDER BY p.name`, st.low_stock_default, ...p);
  if (sp.f === "low") rows = rows.filter((r) => r.low > 0 || r.out_ > 0);
  const tot = all<{ pieces: number; value: number; retail: number; low: number; out_: number }>(
    `SELECT COALESCE(SUM(MAX(v.qty,0)),0) AS pieces, COALESCE(SUM(MAX(v.qty,0)*v.cost),0) AS value, COALESCE(SUM(MAX(v.qty,0)*v.price),0) AS retail,
            SUM(CASE WHEN v.qty > 0 AND v.qty <= COALESCE(p.min_qty, ?) THEN 1 ELSE 0 END) AS low, SUM(CASE WHEN v.qty <= 0 THEN 1 ELSE 0 END) AS out_
       FROM variants v JOIN products p ON p.id = v.product_id WHERE v.store_id = ? AND v.active = 1 AND p.active = 1`, st.low_stock_default, u.store_id)[0];

  return (
    <>
      <PageHeader title="الأصناف والمخزون" subtitle="كل صنف له مقاسات وألوان، ولكل منها كمية وباركود وسعر"
        actions={<>
          <ExcelBar ids={["products", "categories"]} />
          <Link href="/products/labels" className="btn-ghost">{I.barcode} طباعة ملصقات باركود</Link>
          {edit && <Link href="/products/new" className="btn-primary">{I.plus} صنف جديد</Link>}
        </>} />
      <Flash msg={sp.ok} />
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="عدد القطع في المحل" value={tot.pieces.toLocaleString("en-US")} icon={I.box} />
        {seeCost ? <Stat label="قيمة المخزون (بسعر التكلفة)" value={M(tot.value)} tone="gold" hint={`بسعر البيع ${M(tot.retail)}`} />
          : <Stat label="قيمة المخزون (بسعر البيع)" value={M(tot.retail)} tone="gold" />}
        <Stat label="قارب على النفاد" value={tot.low ?? 0} tone="blue" href="/products?f=low" hint="مقاس/لون" />
        <Stat label="نفد من المحل" value={tot.out_ ?? 0} tone="red" href="/products?f=low" hint="مقاس/لون" />
      </div>
      <div className="grid gap-5 xl:grid-cols-[1fr_260px]">
        <div className="min-w-0">
          <form className="card mb-4 flex flex-wrap items-end gap-3 p-4">
            <div className="min-w-52 flex-1"><label className="label">بحث</label><input name="q" defaultValue={sp.q} placeholder="الاسم، الماركة، اللون، المقاس أو الباركود" className="input" /></div>
            <div><label className="label">القسم</label>
              <AutoSubmitSelect name="cat" defaultValue={sp.cat ?? ""} className="input"><option value="">كل الأقسام</option>{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</AutoSubmitSelect></div>
            <div><label className="label">عرض</label>
              <AutoSubmitSelect name="f" defaultValue={sp.f ?? ""} className="input"><option value="">الأصناف الفعالة</option><option value="low">الناقصة والنافدة فقط</option><option value="inactive">الموقوفة</option></AutoSubmitSelect></div>
            <button className="btn-primary">بحث</button>
          </form>
          <Section title={`الأصناف (${rows.length})`}>
            {rows.length === 0 ? <Empty>لا توجد أصناف. {edit && <Link className="link" href="/products/new">أضف أول صنف</Link>} أو استورد من Excel من الإعدادات.</Empty> : (
              <TableWrap>
                <table className="table">
                  <thead><tr><th>الصنف</th><th>القسم</th><th>المقاسات / الألوان</th><th>الكمية</th><th>سعر البيع</th>{seeCost && <th>قيمة التكلفة</th>}<th>الحالة</th></tr></thead>
                  <tbody>{rows.map((r) => (
                    <tr key={r.id}>
                      <td><Link href={`/products/view?id=${r.id}`} className="link font-semibold">{r.name}</Link>{r.brand && <span className="block text-xs text-stone-400">{r.brand}</span>}</td>
                      <td className="text-stone-500">{r.category ?? "—"}</td>
                      <td className="max-w-64 text-xs text-stone-600">{r.sizes?.split(",").join(" · ") || "—"}<span className="block text-stone-400">{r.colors?.split(",").join("، ")}</span></td>
                      <td className="font-bold tabular-nums">{r.qty}<span className="block text-xs font-normal text-stone-400">{r.variants} نوع</span></td>
                      <td className="tabular-nums">{r.minp === r.maxp ? M(r.minp) : <>{M(r.minp)}<span className="block text-xs text-stone-400">إلى {M(r.maxp)}</span></>}</td>
                      {seeCost && <td className="tabular-nums text-stone-600">{M(r.value)}</td>}
                      <td className="space-y-1">{r.out_ > 0 && <Badge tone="red">نفد {r.out_}</Badge>} {r.low > 0 && <Badge tone="amber">ناقص {r.low}</Badge>} {!r.out_ && !r.low && <Badge tone="green">متوفر</Badge>}</td>
                    </tr>
                  ))}</tbody>
                </table>
              </TableWrap>
            )}
          </Section>
        </div>
        <Section title="الأقسام" className="self-start">
          <ul className="divide-y divide-stone-100 text-sm">
            {cats.map((c) => <li key={c.id}><Link href={`/products?cat=${c.id}`} className="flex justify-between px-5 py-2 hover:bg-stone-50"><span>{c.name}</span><span className="text-stone-400">{c.n}</span></Link></li>)}
          </ul>
          {edit && <form action={addCategory} className="flex gap-2 border-t border-stone-100 p-3"><input name="name" required placeholder="قسم جديد" className="input py-1.5" /><SubmitButton className="btn-primary btn-sm">+</SubmitButton></form>}
        </Section>
      </div>
    </>
  );
}
