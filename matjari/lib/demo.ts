import { all, get, moveStock, newBarcode, run, tx } from "./db";
import type { User } from "./auth";
import { createPurchase, createReturn, createSale, addExpense, customerPayment, expectedCash, startShift, endShift } from "./ops";
import { addDays, today } from "./utils";

/** Remove every business record of the store (keeps the store, users and categories). */
export function wipeStore(storeId: number) {
  tx(() => {
    for (const t of ["cash_moves", "shifts", "customer_entries", "supplier_entries", "expenses", "stock_moves"]) run(`DELETE FROM ${t} WHERE store_id = ?`, storeId);
    run("DELETE FROM returns WHERE store_id = ?", storeId);
    run("DELETE FROM sales WHERE store_id = ?", storeId);
    run("DELETE FROM purchases WHERE store_id = ?", storeId);
    run("DELETE FROM products WHERE store_id = ?", storeId);
    run("DELETE FROM customers WHERE store_id = ?", storeId);
    run("DELETE FROM suppliers WHERE store_id = ?", storeId);
    run("DELETE FROM counters WHERE store_id = ?", storeId);
  });
}

// deterministic pseudo-random so the demo looks the same each time
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)];
const int = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1));

const PRODUCTS: { name: string; cat: string; brand?: string; sizes: string[]; colors: string[]; cost: number; price: number }[] = [
  { name: "قميص كتان كم طويل", cat: "قمصان", brand: "LC", sizes: ["M", "L", "XL", "XXL"], colors: ["أبيض", "كحلي", "بيج"], cost: 95000, price: 145000 },
  { name: "قميص رسمي سليم فيت", cat: "قمصان", sizes: ["S", "M", "L", "XL"], colors: ["أبيض", "أزرق"], cost: 80000, price: 125000 },
  { name: "بنطلون جينز سليم", cat: "بناطيل", brand: "Denim", sizes: ["30", "32", "34", "36"], colors: ["أزرق", "أسود"], cost: 120000, price: 185000 },
  { name: "بنطلون قماش كلاسيك", cat: "بناطيل", sizes: ["30", "32", "34", "36", "38"], colors: ["كحلي", "رمادي"], cost: 90000, price: 140000 },
  { name: "تيشيرت قطن بولو", cat: "تيشيرتات", sizes: ["M", "L", "XL"], colors: ["أسود", "أبيض", "زيتي", "خمري"], cost: 45000, price: 75000 },
  { name: "تيشيرت رياضي", cat: "تيشيرتات", sizes: ["S", "M", "L", "XL"], colors: ["رمادي", "أسود"], cost: 35000, price: 60000 },
  { name: "جاكيت جلد شتوي", cat: "جاكيتات", sizes: ["L", "XL", "XXL"], colors: ["أسود", "بني"], cost: 350000, price: 520000 },
  { name: "كنزة صوف", cat: "جاكيتات", sizes: ["M", "L", "XL"], colors: ["كحلي", "بيج", "رمادي"], cost: 110000, price: 170000 },
  { name: "طقم ولادي رياضي", cat: "ألبسة ولادية", sizes: ["4", "6", "8", "10", "12"], colors: ["أزرق", "أحمر"], cost: 60000, price: 95000 },
  { name: "بيجاما ولادية قطن", cat: "ألبسة ولادية", sizes: ["2", "4", "6", "8"], colors: ["أزرق", "زهري"], cost: 40000, price: 65000 },
  { name: "جينز ولادي", cat: "ألبسة ولادية", sizes: ["6", "8", "10", "12", "14"], colors: ["أزرق"], cost: 55000, price: 85000 },
  { name: "حزام جلد طبيعي", cat: "إكسسوارات", sizes: [], colors: ["أسود", "بني"], cost: 30000, price: 55000 },
  { name: "محفظة رجالية", cat: "إكسسوارات", sizes: [], colors: ["أسود", "بني"], cost: 35000, price: 60000 },
  { name: "جوارب قطن (3 أزواج)", cat: "إكسسوارات", sizes: [], colors: [], cost: 12000, price: 22000 },
  { name: "حذاء رياضي", cat: "أحذية", sizes: ["40", "41", "42", "43", "44"], colors: ["أبيض", "أسود"], cost: 180000, price: 270000 },
];
const CUSTOMERS = [["أبو محمد الحلبي", "0933123456"], ["سامر الخطيب", "0944556677"], ["أم أحمد", "0988112233"], ["خالد العلي", "0955667788"],
  ["محمود درويش", "0932445566"], ["رامي حداد", "0947889900"], ["أبو خليل", "0991223344"], ["يوسف النجار", "0936778899"]];
const SUPPLIERS = [["مستودع الشام للألبسة", "0112233445"], ["معمل النسيج الحديث - حلب", "0213344556"], ["إكسسوارات البركة", "0933001122"]];

function backdate(storeId: number, at: string, tables: [string, string, number][]) {
  for (const [t, col, id] of tables) run(`UPDATE ${t} SET ${col} = ? WHERE ${t === "sales" || t === "returns" || t === "purchases" ? "id" : "ref_id"} = ? AND store_id = ?`, at, id, storeId);
}

export function loadDemo(u: User): string {
  if (get("SELECT 1 FROM products WHERE store_id = ?", u.store_id)) return "يوجد أصناف بالفعل — امسح البيانات أولاً إن أردت تجربة البيانات التجريبية";
  seed = 7;
  const sid = u.store_id;
  const catId = (n: string) => get<{ id: number }>("SELECT id FROM categories WHERE store_id = ? AND name = ?", sid, n)?.id ?? Number(run("INSERT INTO categories (store_id, name) VALUES (?,?)", sid, n).lastInsertRowid);
  const start = addDays(today(), -45);
  const allV: { id: number; price: number }[] = [];
  tx(() => {
    for (const [n, p] of CUSTOMERS) run("INSERT INTO customers (store_id, name, phone, created_at) VALUES (?,?,?,?)", sid, n, p, start);
    for (const [n, p] of SUPPLIERS) run("INSERT INTO suppliers (store_id, name, phone, created_at) VALUES (?,?,?,?)", sid, n, p, start);
    for (const p of PRODUCTS) {
      const pid = Number(run("INSERT INTO products (store_id, name, category_id, brand, created_at) VALUES (?,?,?,?,?)", sid, p.name, catId(p.cat), p.brand ?? null, start).lastInsertRowid);
      for (const s of p.sizes.length ? p.sizes : [""]) for (const c of p.colors.length ? p.colors : [""]) {
        const vid = Number(run("INSERT INTO variants (product_id, store_id, size, color, barcode, price, cost, qty) VALUES (?,?,?,?,?,?,?,0)", pid, sid, s || null, c || null, newBarcode(sid), p.price, p.cost).lastInsertRowid);
        moveStock(sid, vid, int(4, 9), "opening", null, u.id, "رصيد أول المدة");
        allV.push({ id: vid, price: p.price });
      }
    }
    run("UPDATE stock_moves SET date = ? WHERE store_id = ?", `${start} 09:00:00`, sid);
  });
  const custs = all<{ id: number }>("SELECT id FROM customers WHERE store_id = ?", sid).map((c) => c.id);
  const supps = all<{ id: number }>("SELECT id FROM suppliers WHERE store_id = ?", sid).map((s) => s.id);

  let nSales = 0;
  for (let d = 45; d >= 0; d--) {
    const day = addDays(today(), -d);
    if (new Date(day + "T00:00:00").getDay() === 5 && d !== 0) continue; // closed on Fridays
    // purchases: restock every ~10 days
    if (d % 7 === 3) {
      const items = Array.from({ length: int(10, 16) }, () => pick(all<{ id: number; cost: number }>("SELECT id, cost FROM variants WHERE store_id = ? ORDER BY qty LIMIT 30", sid)))
        .filter((v, i, a) => a.findIndex((x) => x.id === v.id) === i).map((v) => ({ variant_id: v.id, qty: int(4, 8), cost: v.cost }));
      const total = items.reduce((a, i) => a + i.qty * i.cost, 0);
      const pid = createPurchase(u, { supplier_id: pick(supps), supplier_invoice: `F-${int(1000, 9999)}`, date: day, items, paid: Math.round((total * pick([1, 0.5, 0.7, 0])) / 1000) * 1000, from_drawer: false, notes: null });
      run("UPDATE stock_moves SET date = ? WHERE reason = 'purchase' AND ref_id = ? AND store_id = ?", `${day} 10:00:00`, pid, sid);
    }
    const shiftId = startShift(u, 50000);
    run("UPDATE shifts SET opened_at = ? WHERE id = ?", `${day} 10:00:00`, shiftId);
    const n = d === 0 ? 4 : int(3, 9);
    for (let k = 0; k < n; k++) {
      const at = `${day} ${String(11 + Math.floor((k * 10) / n)).padStart(2, "0")}:${String(int(0, 59)).padStart(2, "0")}:00`;
      const lines = Array.from({ length: int(1, 3) }, () => pick(allV)).filter((v, i, a) => a.findIndex((x) => x.id === v.id) === i);
      const avail = lines.filter((l) => (get<{ qty: number }>("SELECT qty FROM variants WHERE id = ?", l.id)?.qty ?? 0) >= 1);
      if (!avail.length) continue;
      const subtotal = avail.reduce((a, l) => a + l.price, 0);
      const discount = rnd() < 0.25 ? Math.round((subtotal * 0.05) / 1000) * 1000 : 0;
      const due = subtotal - discount;
      const debt = rnd() < 0.15;
      const other = !debt && rnd() < 0.2;
      const customer = debt || rnd() < 0.3 ? pick(custs) : null;
      try {
        const saleId = createSale(u, {
          items: avail.map((l) => ({ variant_id: l.id, qty: 1, price: l.price })), discount, customer_id: customer,
          paid_cash: debt ? Math.round((due * 0.4) / 1000) * 1000 : other ? 0 : Math.ceil(due / 50000) * 50000, paid_other: other ? due : 0,
          exchange_return_id: null, notes: null,
        });
        nSales++;
        backdate(sid, at, [["sales", "date", saleId], ["stock_moves", "date", saleId], ["cash_moves", "date", saleId], ["customer_entries", "date", saleId]]);
        if (rnd() < 0.05) {
          const it = get<{ id: number }>("SELECT id FROM sale_items WHERE sale_id = ? LIMIT 1", saleId)!;
          const rid = createReturn(u, { sale_id: saleId, items: [{ sale_item_id: it.id, qty: 1 }], method: "cash", notes: "المقاس غير مناسب" });
          backdate(sid, at.replace(/ (\d\d)/, (_, h) => ` ${String(Math.min(21, Number(h) + 1)).padStart(2, "0")}`), [["returns", "date", rid], ["stock_moves", "date", rid], ["cash_moves", "date", rid]]);
        }
      } catch { /* out of stock etc. */ }
    }
    if (rnd() < 0.3) {
      const c = pick(custs);
      const bal = get<{ b: number }>("SELECT COALESCE(SUM(debit-credit),0) AS b FROM customer_entries WHERE customer_id = ?", c)!.b;
      if (bal > 0) {
        customerPayment(u, c, Math.min(bal, Math.round((bal * 0.5) / 1000) * 1000 || bal), "cash", null);
        run("UPDATE customer_entries SET date = ? WHERE id = (SELECT MAX(id) FROM customer_entries WHERE customer_id = ?)", `${day} 18:00:00`, c);
        run("UPDATE cash_moves SET date = ? WHERE id = (SELECT MAX(id) FROM cash_moves WHERE store_id = ?)", `${day} 18:00:00`, sid);
      }
    }
    if (day.endsWith("-01") || d === 45) addExpense(u, { category: "إيجار", description: "إيجار المحل الشهري", amount: 1500000, date: day, from_drawer: false });
    if (d % 15 === 0) addExpense(u, { category: "كهرباء وماء", description: "فاتورة/أمبيرات", amount: 150000, date: day, from_drawer: true });
    if (d % 7 === 2) addExpense(u, { category: "رواتب", description: "راتب أسبوعي للعامل", amount: 250000, date: day, from_drawer: true });
    if (d % 9 === 4) addExpense(u, { category: "تغليف وأكياس", description: "أكياس بشعار المحل", amount: 40000, date: day, from_drawer: true });
    run("UPDATE cash_moves SET date = ? WHERE shift_id = ? AND kind = 'expense'", `${day} 19:00:00`, shiftId);
    if (d !== 0) {
      const exp = expectedCash(shiftId);
      endShift(u, exp - (rnd() < 0.15 ? 5000 : 0), null);
      run("UPDATE shifts SET closed_at = ? WHERE id = ?", `${day} 21:30:00`, shiftId);
    }
  }
  return `تم تحميل بيانات تجريبية: ${PRODUCTS.length} صنف، ${CUSTOMERS.length} زبائن، ${nSales} فاتورة بيع على ${45} يوماً`;
}
