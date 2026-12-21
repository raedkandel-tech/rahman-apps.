// Excel sheets of the store app («متجري»), in import order:
// sections → items (one row per size/colour) → customers → suppliers → expenses → purchases.
// Sales and returns are exported only (they are made at the cashier).
import { all, get, moveStock, newBarcode, run } from "./db";
import { can, currentUser, type User } from "./auth";
import { createPurchase } from "./ops";
import { EXPENSE_CATEGORIES, today } from "./utils";
import { norm, nz, RowError, upsert, type Entity, type Row } from "./sheets";

export const APP_NAME = "متجري";
export const FILE_BASE = "متجري";

export function allowed(e: Entity, mode: "import" | "export") {
  const perm = mode === "export" ? e.exportPerm ?? e.perm : e.perm;
  return !perm || can(currentUser(), perm);
}

const me = (): User => {
  const u = currentUser();
  if (!u) throw new RowError("سجّل الدخول أولاً");
  return u;
};
/** Ignore a record number that belongs to another store. */
const own = (table: string, v: Row) => {
  if (v.id && !get(`SELECT 1 FROM ${table} WHERE id = ? AND store_id = ?`, v.id, me().store_id)) v.id = null;
  return v;
};
const r2 = (n: number) => Math.round(n * 100) / 100;

function categoryId(name: unknown): number | null {
  const n = norm(name);
  if (!n) return null;
  const s = me().store_id;
  return get<{ id: number }>("SELECT id FROM categories WHERE store_id = ? AND name = ?", s, n)?.id
    ?? run("INSERT INTO categories (store_id, name) VALUES (?, ?)", s, n).lastInsertRowid;
}
function byName(table: "customers" | "suppliers", name: unknown, label: string, create = false): number | null {
  const n = norm(name);
  if (!n) return null;
  const s = me().store_id;
  const hits = all<{ id: number }>(`SELECT id FROM ${table} WHERE store_id = ? AND name = ?`, s, n);
  if (hits.length > 1) throw new RowError(`«${label}»: يوجد أكثر من سجل باسم «${n}»`);
  if (hits[0]) return hits[0].id;
  if (create) return run(`INSERT INTO ${table} (store_id, name) VALUES (?, ?)`, s, n).lastInsertRowid;
  throw new RowError(`«${label}»: «${n}» غير موجود. أضفه أولاً`);
}
/** An item (size/colour) by barcode, or by name + size + colour. */
function findVariant(v: Row): number | undefined {
  const s = me().store_id;
  if (v.barcode) {
    const b = get<{ id: number }>("SELECT id FROM variants WHERE store_id = ? AND barcode = ?", s, norm(v.barcode));
    if (b) return b.id;
  }
  if (!v.product) return undefined;
  const hits = all<{ id: number }>(
    `SELECT v.id FROM variants v JOIN products p ON p.id = v.product_id
      WHERE v.store_id = ? AND p.name = ? AND COALESCE(v.size,'') = ? AND COALESCE(v.color,'') = ?`,
    s, norm(v.product), norm(v.size), norm(v.color));
  if (hits.length > 1) throw new RowError(`يوجد أكثر من قطعة «${norm(v.product)}» بالمقاس واللون نفسهما. اكتب الباركود`);
  return hits[0]?.id;
}

/* purchases: rows are collected, then saved as invoices (rows with the same invoice number together) */
type PLine = { row: Row; variant: number; supplier: number | null };
let pending = new Map<string, PLine[]>();

export const ENTITIES: Entity[] = [
  {
    id: "categories", sheet: "الأقسام", title: "الأقسام", perm: "products_edit", exportPerm: "products",
    cols: [{ key: "name", label: "اسم القسم", required: true, width: 22 }],
    rows: () => all("SELECT id, name FROM categories WHERE store_id = ? ORDER BY name", me().store_id),
    save: (v) => {
      own("categories", v);
      return upsert("categories", v, { store_id: me().store_id, name: v.name },
        () => get<{ id: number }>("SELECT id FROM categories WHERE store_id = ? AND name = ?", me().store_id, v.name)?.id).res;
    },
  },
  {
    id: "products", sheet: "الأصناف", title: "الأصناف والمخزون", perm: "products_edit", exportPerm: "products",
    note: "كل صف = قطعة بمقاس ولون. للصنف الواحد بعدة مقاسات اكتب اسمه في عدة صفوف. تعديل «الكمية» يسجَّل كتعديل مخزون.",
    cols: [
      { key: "product", label: "اسم الصنف", required: true, width: 24 },
      { key: "category", label: "القسم", hint: "إن لم يكن موجوداً يُضاف", width: 16 },
      { key: "brand", label: "الماركة" },
      { key: "size", label: "المقاس" },
      { key: "color", label: "اللون" },
      { key: "barcode", label: "الباركود", hint: "اتركه فارغاً ليُولَّد تلقائياً", width: 16 },
      { key: "price", label: "سعر البيع", kind: "number", required: true },
      { key: "cost", label: "سعر الشراء", kind: "number" },
      { key: "qty", label: "الكمية", kind: "number", hint: "الكمية الموجودة الآن في المحل" },
      { key: "min_qty", label: "حد التنبيه", kind: "int", hint: "تنبيه عندما تقل الكمية عنه" },
      { key: "active", label: "فعّال", kind: "bool" },
      { key: "notes", label: "ملاحظات", width: 20 },
    ],
    rows: () => {
      const showCost = can(currentUser(), "see_cost");
      return all<Row>(`SELECT v.id, p.name AS product, c.name AS category, p.brand, v.size, v.color, v.barcode, v.price, v.cost, v.qty, p.min_qty,
          (v.active AND p.active) AS active, p.notes
        FROM variants v JOIN products p ON p.id = v.product_id LEFT JOIN categories c ON c.id = p.category_id
        WHERE v.store_id = ? ORDER BY p.name, v.size, v.color`, me().store_id).map((r) => (showCost ? r : { ...r, cost: null }));
    },
    save: (v) => {
      const u = me();
      own("variants", v);
      const vid = v.id || findVariant(v);
      const cur = vid ? get<{ product_id: number; qty: number }>("SELECT product_id, qty FROM variants WHERE id = ?", vid) : undefined;
      if (v.barcode) {
        const other = get<{ id: number }>("SELECT id FROM variants WHERE store_id = ? AND barcode = ? AND id <> ?", u.store_id, norm(v.barcode), vid ?? -1);
        if (other) throw new RowError(`الباركود «${norm(v.barcode)}» مستخدم لقطعة أخرى`);
      }
      // product (shared by its sizes/colours)
      const pid = cur?.product_id ?? get<{ id: number }>("SELECT id FROM products WHERE store_id = ? AND name = ? ORDER BY id LIMIT 1", u.store_id, norm(v.product))?.id;
      const prod = upsert("products", { id: pid }, {
        store_id: u.store_id, name: v.product, category_id: v.category === undefined ? undefined : categoryId(v.category), brand: v.brand,
        min_qty: v.min_qty, notes: v.notes, active: v.active === undefined || v.active === null ? undefined : v.active,
      });
      const r = upsert("variants", { id: vid }, {
        product_id: prod.id, store_id: u.store_id, size: v.size, color: v.color,
        barcode: v.barcode ?? (vid ? undefined : newBarcode(u.store_id)),
        price: v.price < 0 ? 0 : v.price, cost: v.cost === undefined ? undefined : Math.max(0, v.cost ?? 0),
        active: v.active === undefined || v.active === null ? undefined : v.active,
      });
      let res = r.res === "skipped" && prod.res === "updated" ? "updated" as const : r.res;
      if (v.qty !== undefined && v.qty !== null) {
        const have = cur?.qty ?? 0;
        const diff = r2(v.qty - have);
        if (Math.abs(diff) > 0.0001) {
          moveStock(u.store_id, r.id, diff, cur ? "adjust" : "opening", null, u.id, cur ? "تعديل من ملف Excel" : "رصيد أول المدة (Excel)");
          if (res === "skipped") res = "updated";
        }
      }
      return res;
    },
    lists: () => ({ "الأقسام": all<{ name: string }>("SELECT name FROM categories WHERE store_id = ? ORDER BY name", me().store_id).map((r) => r.name) }),
  },
  {
    id: "customers", sheet: "الزبائن", title: "الزبائن", perm: "customers",
    note: "«الرصيد السابق» يُسجَّل مرة واحدة عند إضافة الزبون (دين قديم عليه).",
    cols: [
      { key: "name", label: "اسم الزبون", required: true, width: 22 },
      { key: "phone", label: "الهاتف", width: 16 },
      { key: "notes", label: "ملاحظات", width: 22 },
      { key: "opening", label: "رصيد سابق (دين عليه)", kind: "number", hint: "للزبائن الجدد فقط" },
      { key: "balance", label: "الرصيد الحالي", readOnly: true },
    ],
    rows: () => all(`SELECT c.*, COALESCE((SELECT SUM(debit - credit) FROM customer_entries e WHERE e.customer_id = c.id),0) AS balance
      FROM customers c WHERE c.store_id = ? ORDER BY c.name`, me().store_id),
    save: (v) => {
      const u = me();
      own("customers", v);
      const r = upsert("customers", v, { store_id: u.store_id, name: v.name, phone: v.phone, notes: v.notes },
        () => get<{ id: number }>("SELECT id FROM customers WHERE store_id = ? AND name = ?", u.store_id, v.name)?.id);
      if (r.res === "new" && v.opening > 0)
        run("INSERT INTO customer_entries (store_id, customer_id, date, kind, debit, note, user_id) VALUES (?,?,?,?,?,?,?)", u.store_id, r.id, today(), "opening", v.opening, "رصيد سابق (دفتر قديم)", u.id);
      return r.res;
    },
  },
  {
    id: "suppliers", sheet: "الموردون", title: "الموردون", perm: "suppliers",
    note: "«الرصيد السابق» يُسجَّل مرة واحدة عند إضافة المورد (دين قديم له).",
    cols: [
      { key: "name", label: "اسم المورد", required: true, width: 22 },
      { key: "phone", label: "الهاتف", width: 16 },
      { key: "notes", label: "ملاحظات", width: 22 },
      { key: "opening", label: "رصيد سابق (دين له)", kind: "number", hint: "للموردين الجدد فقط" },
      { key: "balance", label: "الرصيد الحالي", readOnly: true },
    ],
    rows: () => all(`SELECT s.*, COALESCE((SELECT SUM(credit - debit) FROM supplier_entries e WHERE e.supplier_id = s.id),0) AS balance
      FROM suppliers s WHERE s.store_id = ? ORDER BY s.name`, me().store_id),
    save: (v) => {
      const u = me();
      own("suppliers", v);
      const r = upsert("suppliers", v, { store_id: u.store_id, name: v.name, phone: v.phone, notes: v.notes },
        () => get<{ id: number }>("SELECT id FROM suppliers WHERE store_id = ? AND name = ?", u.store_id, v.name)?.id);
      if (r.res === "new" && v.opening > 0)
        run("INSERT INTO supplier_entries (store_id, supplier_id, date, kind, credit, note, user_id) VALUES (?,?,?,?,?,?,?)", u.store_id, r.id, today(), "opening", v.opening, "رصيد سابق", u.id);
      return r.res;
    },
  },
  {
    id: "expenses", sheet: "المصروفات", title: "المصروفات", perm: "expenses",
    note: "المصروفات المستوردة لا تُخصم من درج الكاشير.",
    cols: [
      { key: "date", label: "التاريخ", kind: "date", required: true },
      { key: "category", label: "البند", required: true, hint: EXPENSE_CATEGORIES.join("، "), width: 18 },
      { key: "description", label: "البيان", width: 24 },
      { key: "amount", label: "المبلغ", kind: "number", required: true },
    ],
    rows: () => all("SELECT id, date, category, description, amount FROM expenses WHERE store_id = ? ORDER BY date DESC, id DESC", me().store_id),
    save: (v) => {
      const u = me();
      own("expenses", v);
      if (v.amount <= 0) throw new RowError("المبلغ يجب أن يكون أكبر من صفر");
      return upsert("expenses", v, { store_id: u.store_id, date: v.date, category: v.category, description: v.description, amount: v.amount, user_id: v.id ? undefined : u.id }).res;
    },
    lists: () => ({ "بنود المصروفات": EXPENSE_CATEGORIES }),
  },
  {
    id: "purchases", sheet: "المشتريات", title: "فواتير الشراء", perm: "purchases",
    note: "كل صف = قطعة في فاتورة. الصفوف التي لها «رقم الفاتورة» نفسه تُحفظ فاتورة واحدة. الفواتير الموجودة مسبقاً لا تُستورد مرة ثانية.",
    cols: [
      { key: "number", label: "رقم الفاتورة", required: true, hint: "أي رقم يجمع صفوف الفاتورة الواحدة، مثال: 1", width: 14 },
      { key: "date", label: "التاريخ", kind: "date" },
      { key: "supplier", label: "المورد", hint: "إن لم يكن موجوداً يُضاف", width: 18 },
      { key: "supplier_invoice", label: "رقم فاتورة المورد" },
      { key: "barcode", label: "الباركود", hint: "أو اكتب اسم الصنف والمقاس واللون", width: 16 },
      { key: "product", label: "الصنف", width: 22 },
      { key: "size", label: "المقاس" },
      { key: "color", label: "اللون" },
      { key: "qty", label: "الكمية", kind: "number", required: true },
      { key: "cost", label: "سعر الشراء", kind: "number", required: true },
      { key: "price", label: "سعر البيع الجديد", kind: "number", hint: "اختياري" },
      { key: "paid", label: "المدفوع للمورد", kind: "number", hint: "يُكتب في أول صف من الفاتورة. الباقي يُسجَّل ديناً للمورد" },
    ],
    rows: () => all(`SELECT pi.id, pu.number, substr(pu.date,1,10) AS date, s.name AS supplier, pu.supplier_invoice, v.barcode, p.name AS product, v.size, v.color,
        pi.qty, pi.cost, NULL AS price, CASE WHEN pi.id = (SELECT MIN(id) FROM purchase_items WHERE purchase_id = pu.id) THEN pu.paid END AS paid
      FROM purchase_items pi JOIN purchases pu ON pu.id = pi.purchase_id LEFT JOIN suppliers s ON s.id = pu.supplier_id
      LEFT JOIN variants v ON v.id = pi.variant_id LEFT JOIN products p ON p.id = v.product_id
      WHERE pu.store_id = ? ORDER BY pu.date DESC, pu.id DESC, pi.id`, me().store_id),
    save: (v) => {
      const u = me();
      const key = norm(v.number);
      if (get("SELECT 1 FROM purchases WHERE store_id = ? AND number = ?", u.store_id, key)) return "skipped";
      const variant = findVariant(v);
      if (!variant) throw new RowError(v.barcode || v.product ? "القطعة غير موجودة في الأصناف. أضفها أولاً في ورقة «الأصناف»" : "اكتب الباركود أو اسم الصنف");
      if (v.qty <= 0) throw new RowError("الكمية يجب أن تكون أكبر من صفر");
      const supplier = byName("suppliers", v.supplier, "المورد", true);
      const lines = pending.get(key) ?? [];
      if (lines[0] && lines[0].supplier !== supplier && supplier !== null) throw new RowError("صفوف الفاتورة الواحدة يجب أن يكون لها المورد نفسه");
      lines.push({ row: v, variant, supplier });
      pending.set(key, lines);
      return "new";
    },
    after: () => {
      const u = me();
      const groups = pending;
      pending = new Map();
      for (const [key, lines] of groups) {
        const first = lines[0].row;
        const supplier = lines.find((l) => l.supplier)?.supplier ?? null;
        const total = lines.reduce((a, l) => a + l.row.qty * l.row.cost, 0);
        const paid = lines.find((l) => l.row.paid != null)?.row.paid ?? (supplier ? 0 : total);
        if (total - paid > 0.009 && !supplier) throw new Error(`فاتورة الشراء «${key}»: المتبقي يُسجَّل ديناً للمورد — اكتب اسم المورد`);
        const pid = createPurchase(u, {
          supplier_id: supplier, supplier_invoice: first.supplier_invoice ?? null, date: first.date ?? today(),
          items: lines.map((l) => ({ variant_id: l.variant, qty: l.row.qty, cost: l.row.cost, price: l.row.price ?? null })),
          paid, from_drawer: false, notes: "مستوردة من Excel",
        });
        // keep the number written in the file, so importing the same file again does not repeat it
        if (!get("SELECT 1 FROM purchases WHERE store_id = ? AND number = ?", u.store_id, key)) run("UPDATE purchases SET number = ? WHERE id = ?", key, pid);
      }
    },
    lists: () => ({ "الموردون": all<{ name: string }>("SELECT name FROM suppliers WHERE store_id = ? ORDER BY name", me().store_id).map((r) => r.name) }),
  },
  {
    id: "sales", sheet: "المبيعات", title: "المبيعات", exportPerm: "sales", exportOnly: true,
    cols: [
      { key: "number", label: "رقم الفاتورة" },
      { key: "date", label: "التاريخ", width: 18 },
      { key: "customer", label: "الزبون", width: 18 },
      { key: "items", label: "الأصناف", width: 40 },
      { key: "subtotal", label: "المجموع" },
      { key: "discount", label: "الخصم" },
      { key: "total", label: "الصافي" },
      { key: "paid_cash", label: "نقداً" },
      { key: "paid_other", label: "شام كاش / تحويل" },
      { key: "on_account", label: "على الحساب" },
      { key: "user", label: "البائع" },
    ],
    rows: () => all(`SELECT s.*, c.name AS customer, u.name AS user,
        (SELECT group_concat(i.name || ' ×' || i.qty, '، ') FROM sale_items i WHERE i.sale_id = s.id) AS items
      FROM sales s LEFT JOIN customers c ON c.id = s.customer_id LEFT JOIN users u ON u.id = s.user_id
      WHERE s.store_id = ? ORDER BY s.date DESC`, me().store_id),
  },
  {
    id: "returns", sheet: "المرتجعات", title: "المرتجعات", exportPerm: "returns", exportOnly: true,
    cols: [
      { key: "number", label: "رقم المرتجع" },
      { key: "date", label: "التاريخ", width: 18 },
      { key: "sale", label: "فاتورة البيع" },
      { key: "total", label: "القيمة" },
      { key: "refund_method", label: "طريقة الإرجاع", kind: "enum", options: { cash: "نقداً", account: "من حساب الزبون", exchange: "استبدال" } },
      { key: "notes", label: "ملاحظات", width: 22 },
    ],
    rows: () => all(`SELECT r.*, s.number AS sale FROM returns r JOIN sales s ON s.id = r.sale_id WHERE r.store_id = ? ORDER BY r.date DESC`, me().store_id),
  },
];
