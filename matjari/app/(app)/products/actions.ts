import { redirect } from "@/lib/nav";
import { requireUser } from "@/lib/auth";
import { get, all, run, tx, moveStock, newBarcode, logActivity } from "@/lib/db";
import { num, optStr, str } from "@/lib/utils";

export type NewProduct = {
  name: string; category: string; brand: string; min_qty: number | null; notes: string;
  variants: { size: string; color: string; qty: number; price: number; cost: number; barcode: string }[];
};

function categoryId(storeId: number, name: string): number | null {
  const n = name.trim();
  if (!n) return null;
  const ex = get<{ id: number }>("SELECT id FROM categories WHERE store_id = ? AND name = ?", storeId, n);
  return ex ? ex.id : Number(run("INSERT INTO categories (store_id, name) VALUES (?, ?)", storeId, n).lastInsertRowid);
}

export async function createProduct(p: NewProduct): Promise<{ id?: number; error?: string }> {
  const u = await requireUser("products_edit");
  if (!p.name.trim()) return { error: "اكتب اسم الصنف" };
  if (!p.variants.length) return { error: "أضف مقاساً/لوناً واحداً على الأقل" };
  for (const v of p.variants)
    if (v.barcode && get("SELECT 1 FROM variants WHERE store_id = ? AND barcode = ?", u.store_id, v.barcode)) return { error: `الباركود ${v.barcode} مستخدم لصنف آخر` };
  const id = tx(() => {
    const pid = Number(run("INSERT INTO products (store_id, name, category_id, brand, min_qty, notes) VALUES (?,?,?,?,?,?)",
      u.store_id, p.name.trim(), categoryId(u.store_id, p.category), p.brand.trim() || null, p.min_qty, p.notes.trim() || null).lastInsertRowid);
    for (const v of p.variants) {
      const vid = Number(run("INSERT INTO variants (product_id, store_id, size, color, barcode, price, cost, qty) VALUES (?,?,?,?,?,?,?,0)",
        pid, u.store_id, v.size.trim() || null, v.color.trim() || null, v.barcode.trim() || newBarcode(u.store_id), Math.max(0, v.price), Math.max(0, v.cost)).lastInsertRowid);
      if (v.qty > 0) moveStock(u.store_id, vid, v.qty, "opening", null, u.id, "رصيد أول المدة");
    }
    logActivity(u.store_id, u.id, `إضافة صنف ${p.name}`);
    return pid;
  });
  return { id };
}

export async function updateProduct(id: number, fd: FormData) {
  const u = await requireUser("products_edit");
  const minQ = str(fd, "min_qty");
  run("UPDATE products SET name = ?, category_id = ?, brand = ?, min_qty = ?, notes = ?, active = ? WHERE id = ? AND store_id = ?",
    str(fd, "name"), categoryId(u.store_id, str(fd, "category")), optStr(fd, "brand"), minQ === "" ? null : Number(minQ), optStr(fd, "notes"),
    fd.get("active") ? 1 : 0, id, u.store_id);
  redirect(`/products/view?id=${id}&ok=${encodeURIComponent("تم حفظ بيانات الصنف")}`);
}

export async function updateVariants(id: number, fd: FormData) {
  const u = await requireUser("products_edit");
  const vs = all<{ id: number; barcode: string }>("SELECT id, barcode FROM variants WHERE product_id = ? AND store_id = ?", id, u.store_id);
  let err = "";
  tx(() => {
    for (const v of vs) {
      if (!fd.has(`price_${v.id}`)) continue;
      const bc = str(fd, `barcode_${v.id}`) || v.barcode;
      if (bc !== v.barcode && get("SELECT 1 FROM variants WHERE store_id = ? AND barcode = ? AND id <> ?", u.store_id, bc, v.id)) { err = `الباركود ${bc} مستخدم`; continue; }
      run("UPDATE variants SET size = ?, color = ?, price = ?, cost = ?, barcode = ?, active = ? WHERE id = ?",
        optStr(fd, `size_${v.id}`), optStr(fd, `color_${v.id}`), Math.max(0, num(fd, `price_${v.id}`)), Math.max(0, num(fd, `cost_${v.id}`)), bc, fd.get(`active_${v.id}`) ? 1 : 0, v.id);
    }
  });
  redirect(`/products/view?id=${id}&${err ? `err=${encodeURIComponent(err)}` : `ok=${encodeURIComponent("تم حفظ الأسعار والمقاسات")}`}`);
}

export async function setAllPrices(id: number, fd: FormData) {
  const u = await requireUser("products_edit");
  const price = num(fd, "price", -1);
  if (price >= 0) run("UPDATE variants SET price = ? WHERE product_id = ? AND store_id = ?", price, id, u.store_id);
  redirect(`/products/view?id=${id}&ok=${encodeURIComponent("تم توحيد سعر البيع لكل المقاسات")}`);
}

export async function addVariant(id: number, fd: FormData) {
  const u = await requireUser("products_edit");
  if (!get("SELECT 1 FROM products WHERE id = ? AND store_id = ?", id, u.store_id)) redirect("/products");
  const sizes = str(fd, "sizes").split(/[,،]/).map((s) => s.trim()).filter(Boolean);
  const colors = str(fd, "colors").split(/[,،]/).map((s) => s.trim()).filter(Boolean);
  const qty = Math.max(0, num(fd, "qty"));
  let n = 0;
  tx(() => {
    for (const s of sizes.length ? sizes : [""]) for (const c of colors.length ? colors : [""]) {
      if (get("SELECT 1 FROM variants WHERE product_id = ? AND IFNULL(size,'') = ? AND IFNULL(color,'') = ?", id, s, c)) continue;
      const vid = Number(run("INSERT INTO variants (product_id, store_id, size, color, barcode, price, cost, qty) VALUES (?,?,?,?,?,?,?,0)",
        id, u.store_id, s || null, c || null, newBarcode(u.store_id), Math.max(0, num(fd, "price")), Math.max(0, num(fd, "cost"))).lastInsertRowid);
      if (qty > 0) moveStock(u.store_id, vid, qty, "opening", null, u.id, "رصيد أول المدة");
      n++;
    }
  });
  redirect(`/products/view?id=${id}&ok=${encodeURIComponent(n ? `تمت إضافة ${n} مقاس/لون` : "هذه المقاسات موجودة مسبقاً")}`);
}

/** Stock count: set the actual quantity and record the difference. */
export async function adjustStock(productId: number, fd: FormData) {
  const u = await requireUser("stock_adjust");
  const vid = Number(fd.get("variant_id"));
  const v = get<{ qty: number }>("SELECT qty FROM variants WHERE id = ? AND store_id = ?", vid, u.store_id);
  if (!v) redirect(`/products/view?id=${productId}`);
  const mode = str(fd, "mode");
  const val = num(fd, "value");
  const change = mode === "set" ? val - v!.qty : mode === "add" ? val : -val;
  if (change !== 0) tx(() => moveStock(u.store_id, vid, change, "adjust", null, u.id, optStr(fd, "note") ?? (mode === "set" ? "جرد" : mode === "add" ? "إضافة يدوية" : "تالف/مفقود")));
  redirect(`/products/view?id=${productId}&ok=${encodeURIComponent("تم تعديل الكمية")}`);
}

export async function deleteProduct(id: number) {
  const u = await requireUser("delete_docs");
  const used = get("SELECT 1 FROM sale_items si JOIN variants v ON v.id = si.variant_id WHERE v.product_id = ? UNION SELECT 1 FROM purchase_items pi JOIN variants v ON v.id = pi.variant_id WHERE v.product_id = ?", id, id);
  if (used) {
    run("UPDATE products SET active = 0 WHERE id = ? AND store_id = ?", id, u.store_id);
    redirect(`/products/view?id=${id}&ok=${encodeURIComponent("الصنف عليه حركات بيع/شراء، لذلك تم إيقافه بدل حذفه")}`);
  }
  run("DELETE FROM products WHERE id = ? AND store_id = ?", id, u.store_id);
  logActivity(u.store_id, u.id, `حذف صنف #${id}`);
  redirect("/products?ok=" + encodeURIComponent("تم حذف الصنف"));
}

export async function addCategory(fd: FormData) {
  const u = await requireUser("products_edit");
  categoryId(u.store_id, str(fd, "name"));
  redirect("/products?ok=" + encodeURIComponent("تمت إضافة القسم"));
}
