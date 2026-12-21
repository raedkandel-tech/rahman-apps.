import { all, get, getStore, logActivity, moveStock, nextNo, run, tx } from "./db";
import type { User } from "./auth";
import { can } from "./auth";
import { nowLocal } from "./utils";

export class OpError extends Error {}
const r2 = (n: number) => Math.round(n * 100) / 100;

// ---------------- drawer / shift ----------------
export type Shift = { id: number; user_id: number; opened_at: string; opening_cash: number; user_name: string };

/** One drawer per store: the currently open shift, if any. */
export function openShift(storeId: number): Shift | undefined {
  return get<Shift>(
    "SELECT s.*, u.name AS user_name FROM shifts s JOIN users u ON u.id = s.user_id WHERE s.store_id = ? AND s.closed_at IS NULL ORDER BY s.id DESC LIMIT 1",
    storeId,
  );
}
export function expectedCash(shiftId: number): number {
  const s = get<{ opening_cash: number }>("SELECT opening_cash FROM shifts WHERE id = ?", shiftId)!;
  const m = get<{ v: number }>("SELECT COALESCE(SUM(amount),0) AS v FROM cash_moves WHERE shift_id = ?", shiftId)!.v;
  return r2(s.opening_cash + m);
}
function cashMove(storeId: number, kind: string, amount: number, refId: number | null, userId: number, note?: string) {
  if (Math.abs(amount) < 0.0001) return;
  const sh = openShift(storeId);
  run("INSERT INTO cash_moves (store_id, shift_id, kind, amount, ref_id, note, user_id) VALUES (?,?,?,?,?,?,?)",
    storeId, sh?.id ?? null, kind, r2(amount), refId, note ?? null, userId);
}
export function startShift(u: User, openingCash: number) {
  if (openShift(u.store_id)) throw new OpError("يوجد وردية مفتوحة بالفعل");
  const id = Number(run("INSERT INTO shifts (store_id, user_id, opening_cash) VALUES (?,?,?)", u.store_id, u.id, Math.max(0, openingCash)).lastInsertRowid);
  logActivity(u.store_id, u.id, `فتح وردية برصيد ${openingCash}`);
  return id;
}
export function endShift(u: User, counted: number, notes: string | null) {
  const sh = openShift(u.store_id);
  if (!sh) throw new OpError("لا توجد وردية مفتوحة");
  const expected = expectedCash(sh.id);
  run("UPDATE shifts SET closed_at = datetime('now','localtime'), expected_cash = ?, counted_cash = ?, notes = ? WHERE id = ?", expected, counted, notes, sh.id);
  logActivity(u.store_id, u.id, `إغلاق وردية: المتوقع ${expected} — الفعلي ${counted}`);
  return sh.id;
}
export function drawerMove(u: User, kind: "deposit" | "withdrawal", amount: number, note: string | null) {
  const sh = openShift(u.store_id);
  if (!sh) throw new OpError("افتح الوردية أولاً");
  if (amount <= 0) throw new OpError("مبلغ غير صالح");
  cashMove(u.store_id, kind, kind === "deposit" ? amount : -amount, null, u.id, note ?? undefined);
}

// ---------------- sales ----------------
export type SaleInput = {
  items: { variant_id: number; qty: number; price: number }[];
  discount: number;
  customer_id: number | null;
  paid_cash: number;
  paid_other: number;
  exchange_return_id: number | null;
  notes: string | null;
};

export function createSale(u: User, input: SaleInput): number {
  const store = getStore(u.store_id);
  const items = input.items.filter((i) => i.qty > 0);
  if (!items.length) throw new OpError("السلة فارغة");
  if (!openShift(u.store_id)) throw new OpError("افتح الوردية (الصندوق) قبل البيع");
  const canPrice = can(u, "see_cost");

  return tx(() => {
    const lines = items.map((i) => {
      const v = get<{ id: number; price: number; cost: number; qty: number; size: string | null; color: string | null; name: string }>(
        `SELECT v.id, v.price, v.cost, v.qty, v.size, v.color, p.name FROM variants v JOIN products p ON p.id = v.product_id WHERE v.id = ? AND v.store_id = ?`,
        i.variant_id, u.store_id);
      if (!v) throw new OpError("صنف غير موجود");
      if (!store.allow_negative_stock && v.qty < i.qty)
        throw new OpError(`الكمية غير كافية: ${v.name} ${[v.size, v.color].filter(Boolean).join(" / ")} (المتوفر ${v.qty})`);
      const price = canPrice && i.price >= 0 ? i.price : v.price;
      return { ...v, sale_qty: i.qty, sale_price: price, total: r2(price * i.qty) };
    });
    const subtotal = r2(lines.reduce((a, l) => a + l.total, 0));
    const discount = Math.min(Math.max(0, r2(input.discount || 0)), subtotal);
    const total = r2(subtotal - discount);
    const cost_total = r2(lines.reduce((a, l) => a + l.cost * l.sale_qty, 0));

    // exchange credit (goods returned for exchange)
    let exchange = 0;
    if (input.exchange_return_id) {
      const ret = get<{ total: number; refund_method: string; used_in_sale_id: number | null }>(
        "SELECT total, refund_method, used_in_sale_id FROM returns WHERE id = ? AND store_id = ?", input.exchange_return_id, u.store_id);
      if (!ret || ret.refund_method !== "exchange" || ret.used_in_sale_id) throw new OpError("رصيد الاستبدال غير صالح أو مستخدم");
      exchange = ret.total;
    }
    const exchangeUsed = Math.min(exchange, total);
    let due = r2(total - exchangeUsed);
    const paidOther = Math.min(Math.max(0, r2(input.paid_other || 0)), due);
    due = r2(due - paidOther);
    const cashTendered = Math.max(0, r2(input.paid_cash || 0));
    const paidCash = Math.min(cashTendered, due);
    const onAccount = r2(due - paidCash);
    if (onAccount > 0.009 && !input.customer_id) throw new OpError("المبلغ المتبقي يُسجَّل ديناً — اختر الزبون أولاً");
    const changeGiven = r2(cashTendered - paidCash + (exchange - exchangeUsed)); // leftover exchange credit is refunded in cash

    const number = nextNo(u.store_id, "sale", "S");
    const saleId = Number(run(
      `INSERT INTO sales (store_id, number, date, customer_id, user_id, shift_id, subtotal, discount, total, cost_total, paid_cash, paid_other, on_account,
         exchange_credit, exchange_return_id, change_given, notes) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      u.store_id, number, nowLocal(), input.customer_id, u.id, openShift(u.store_id)!.id, subtotal, discount, total, cost_total,
      paidCash, paidOther, onAccount, exchangeUsed, input.exchange_return_id, Math.max(0, changeGiven), input.notes,
    ).lastInsertRowid);

    for (const l of lines) {
      run("INSERT INTO sale_items (sale_id, variant_id, name, size, color, qty, price, cost, total) VALUES (?,?,?,?,?,?,?,?,?)",
        saleId, l.id, l.name, l.size, l.color, l.sale_qty, l.sale_price, l.cost, l.total);
      moveStock(u.store_id, l.id, -l.sale_qty, "sale", saleId, u.id);
    }
    if (paidCash > 0) cashMove(u.store_id, "sale", paidCash, saleId, u.id, number);
    if (exchange - exchangeUsed > 0.009) cashMove(u.store_id, "refund", -(exchange - exchangeUsed), saleId, u.id, "فرق استبدال");
    if (input.exchange_return_id) run("UPDATE returns SET used_in_sale_id = ? WHERE id = ?", saleId, input.exchange_return_id);
    if (onAccount > 0.009)
      run("INSERT INTO customer_entries (store_id, customer_id, date, kind, debit, ref_id, note, user_id) VALUES (?,?,?,?,?,?,?,?)",
        u.store_id, input.customer_id, nowLocal(), "sale", onAccount, saleId, `فاتورة ${number}`, u.id);
    if (discount > 0) logActivity(u.store_id, u.id, `خصم ${discount} على الفاتورة ${number}`);
    return saleId;
  });
}

/** Owner only: cancel a sale completely (no returns on it). */
export function deleteSale(u: User, saleId: number) {
  tx(() => {
    const s = get<{ number: string; paid_cash: number; exchange_return_id: number | null }>("SELECT number, paid_cash, exchange_return_id FROM sales WHERE id = ? AND store_id = ?", saleId, u.store_id);
    if (!s) throw new OpError("الفاتورة غير موجودة");
    if (get("SELECT 1 FROM returns WHERE sale_id = ?", saleId)) throw new OpError("على الفاتورة مرتجعات — لا يمكن إلغاؤها");
    for (const it of all<{ variant_id: number | null; qty: number }>("SELECT variant_id, qty FROM sale_items WHERE sale_id = ?", saleId))
      if (it.variant_id) moveStock(u.store_id, it.variant_id, it.qty, "sale_delete", saleId, u.id, `إلغاء ${s.number}`);
    run("DELETE FROM customer_entries WHERE kind = 'sale' AND ref_id = ? AND store_id = ?", saleId, u.store_id);
    const cash = get<{ v: number }>("SELECT COALESCE(SUM(amount),0) AS v FROM cash_moves WHERE ref_id = ? AND kind IN ('sale','refund') AND store_id = ? AND note NOT LIKE 'مرتجع%'", saleId, u.store_id)!.v;
    if (Math.abs(cash) > 0.009) cashMove(u.store_id, "refund", -cash, saleId, u.id, `إلغاء فاتورة ${s.number}`);
    if (s.exchange_return_id) run("UPDATE returns SET used_in_sale_id = NULL WHERE id = ?", s.exchange_return_id);
    run("DELETE FROM sales WHERE id = ?", saleId);
    logActivity(u.store_id, u.id, `إلغاء فاتورة البيع ${s.number}`);
  });
}

// ---------------- returns ----------------
export type ReturnInput = { sale_id: number; items: { sale_item_id: number; qty: number }[]; method: "cash" | "account" | "exchange"; notes: string | null };

export function createReturn(u: User, input: ReturnInput): number {
  return tx(() => {
    const sale = get<{ id: number; number: string; customer_id: number | null; subtotal: number; total: number }>(
      "SELECT id, number, customer_id, subtotal, total FROM sales WHERE id = ? AND store_id = ?", input.sale_id, u.store_id);
    if (!sale) throw new OpError("الفاتورة غير موجودة");
    if (input.method === "account" && !sale.customer_id) throw new OpError("الفاتورة بدون زبون — اختر الإرجاع نقداً أو استبدال");
    if (input.method === "cash" && !openShift(u.store_id)) throw new OpError("افتح الوردية لإرجاع مبلغ نقدي");
    const ratio = sale.subtotal > 0 ? sale.total / sale.subtotal : 1; // spread invoice discount over lines
    const lines = input.items.filter((i) => i.qty > 0).map((i) => {
      const it = get<{ id: number; variant_id: number | null; qty: number; returned_qty: number; price: number; cost: number; name: string }>(
        "SELECT * FROM sale_items WHERE id = ? AND sale_id = ?", i.sale_item_id, sale.id);
      if (!it) throw new OpError("صنف غير موجود في الفاتورة");
      if (i.qty > it.qty - it.returned_qty + 1e-9) throw new OpError(`لا يمكن إرجاع أكثر من المباع: ${it.name}`);
      return { ...it, rqty: i.qty, rprice: r2(it.price * ratio) };
    });
    if (!lines.length) throw new OpError("حدد الكميات المرتجعة");
    const total = r2(lines.reduce((a, l) => a + l.rprice * l.rqty, 0));
    const costTotal = r2(lines.reduce((a, l) => a + l.cost * l.rqty, 0));
    const number = nextNo(u.store_id, "return", "R");
    const sh = openShift(u.store_id);
    const rid = Number(run(
      "INSERT INTO returns (store_id, number, sale_id, date, user_id, shift_id, total, cost_total, refund_method, notes) VALUES (?,?,?,?,?,?,?,?,?,?)",
      u.store_id, number, sale.id, nowLocal(), u.id, sh?.id ?? null, total, costTotal, input.method, input.notes).lastInsertRowid);
    for (const l of lines) {
      run("INSERT INTO return_items (return_id, sale_item_id, variant_id, qty, price, cost) VALUES (?,?,?,?,?,?)", rid, l.id, l.variant_id, l.rqty, l.rprice, l.cost);
      run("UPDATE sale_items SET returned_qty = returned_qty + ? WHERE id = ?", l.rqty, l.id);
      if (l.variant_id) moveStock(u.store_id, l.variant_id, l.rqty, "return", rid, u.id, `مرتجع من ${sale.number}`);
    }
    if (input.method === "cash") cashMove(u.store_id, "refund", -total, rid, u.id, `مرتجع ${number}`);
    if (input.method === "account")
      run("INSERT INTO customer_entries (store_id, customer_id, date, kind, credit, ref_id, note, user_id) VALUES (?,?,?,?,?,?,?,?)",
        u.store_id, sale.customer_id, nowLocal(), "return", total, rid, `مرتجع ${number} من ${sale.number}`, u.id);
    logActivity(u.store_id, u.id, `مرتجع ${number} بقيمة ${total}`);
    return rid;
  });
}

/** Exchange credit that was never used: refund it in cash. */
export function refundExchange(u: User, returnId: number) {
  tx(() => {
    const r = get<{ total: number; refund_method: string; used_in_sale_id: number | null; number: string }>(
      "SELECT total, refund_method, used_in_sale_id, number FROM returns WHERE id = ? AND store_id = ?", returnId, u.store_id);
    if (!r || r.refund_method !== "exchange" || r.used_in_sale_id) throw new OpError("لا يوجد رصيد استبدال مفتوح");
    if (!openShift(u.store_id)) throw new OpError("افتح الوردية أولاً");
    run("UPDATE returns SET refund_method = 'cash' WHERE id = ?", returnId);
    cashMove(u.store_id, "refund", -r.total, returnId, u.id, `مرتجع ${r.number}`);
  });
}

// ---------------- purchases ----------------
export type PurchaseInput = {
  supplier_id: number | null;
  supplier_invoice: string | null;
  date: string;
  items: { variant_id: number; qty: number; cost: number; price?: number | null }[];
  paid: number;
  from_drawer: boolean;
  notes: string | null;
};

export function createPurchase(u: User, input: PurchaseInput): number {
  const items = input.items.filter((i) => i.qty > 0);
  if (!items.length) throw new OpError("أضف أصنافاً للفاتورة");
  return tx(() => {
    const total = r2(items.reduce((a, i) => a + i.qty * i.cost, 0));
    const paid = Math.min(Math.max(0, r2(input.paid || 0)), total);
    if (total - paid > 0.009 && !input.supplier_id) throw new OpError("المتبقي يُسجَّل ديناً للمورد — اختر المورد");
    const number = nextNo(u.store_id, "purchase", "P");
    const pid = Number(run(
      "INSERT INTO purchases (store_id, number, supplier_id, supplier_invoice, date, total, paid, paid_from_drawer, user_id, notes) VALUES (?,?,?,?,?,?,?,?,?,?)",
      u.store_id, number, input.supplier_id, input.supplier_invoice, input.date, total, paid, input.from_drawer ? 1 : 0, u.id, input.notes).lastInsertRowid);
    for (const i of items) {
      const v = get<{ qty: number; cost: number; name: string; size: string | null; color: string | null }>(
        "SELECT v.qty, v.cost, p.name, v.size, v.color FROM variants v JOIN products p ON p.id = v.product_id WHERE v.id = ? AND v.store_id = ?", i.variant_id, u.store_id);
      if (!v) throw new OpError("صنف غير موجود");
      const oldQty = Math.max(0, v.qty);
      const avg = oldQty + i.qty > 0 ? r2((oldQty * v.cost + i.qty * i.cost) / (oldQty + i.qty)) : i.cost;
      run("UPDATE variants SET cost = ? WHERE id = ?", avg, i.variant_id);
      if (i.price && i.price > 0) run("UPDATE variants SET price = ? WHERE id = ?", i.price, i.variant_id);
      run("INSERT INTO purchase_items (purchase_id, variant_id, name, qty, cost, total) VALUES (?,?,?,?,?,?)",
        pid, i.variant_id, `${v.name}${v.size || v.color ? " — " + [v.size, v.color].filter(Boolean).join(" / ") : ""}`, i.qty, i.cost, r2(i.qty * i.cost));
      moveStock(u.store_id, i.variant_id, i.qty, "purchase", pid, u.id, number);
    }
    if (input.supplier_id) {
      run("INSERT INTO supplier_entries (store_id, supplier_id, date, kind, credit, ref_id, note, user_id) VALUES (?,?,?,?,?,?,?,?)",
        u.store_id, input.supplier_id, input.date, "purchase", total, pid, `فاتورة شراء ${number}${input.supplier_invoice ? ` (${input.supplier_invoice})` : ""}`, u.id);
      if (paid > 0)
        run("INSERT INTO supplier_entries (store_id, supplier_id, date, kind, debit, ref_id, note, user_id) VALUES (?,?,?,?,?,?,?,?)",
          u.store_id, input.supplier_id, input.date, "payment", paid, pid, `دفعة مع ${number}`, u.id);
    }
    if (paid > 0 && input.from_drawer) cashMove(u.store_id, "purchase", -paid, pid, u.id, number);
    logActivity(u.store_id, u.id, `فاتورة شراء ${number} بقيمة ${total}`);
    return pid;
  });
}

export function deletePurchase(u: User, pid: number) {
  tx(() => {
    const p = get<{ number: string; paid: number; paid_from_drawer: number }>("SELECT number, paid, paid_from_drawer FROM purchases WHERE id = ? AND store_id = ?", pid, u.store_id);
    if (!p) throw new OpError("غير موجودة");
    for (const it of all<{ variant_id: number | null; qty: number }>("SELECT variant_id, qty FROM purchase_items WHERE purchase_id = ?", pid))
      if (it.variant_id) moveStock(u.store_id, it.variant_id, -it.qty, "purchase_delete", pid, u.id, `إلغاء ${p.number}`);
    run("DELETE FROM supplier_entries WHERE ref_id = ? AND kind IN ('purchase','payment') AND store_id = ? AND note LIKE ?", pid, u.store_id, `%${p.number}%`);
    if (p.paid > 0 && p.paid_from_drawer) cashMove(u.store_id, "purchase", p.paid, pid, u.id, `إلغاء ${p.number}`);
    run("DELETE FROM purchases WHERE id = ?", pid);
    logActivity(u.store_id, u.id, `إلغاء فاتورة شراء ${p.number}`);
  });
}

// ---------------- accounts ----------------
export function customerPayment(u: User, customerId: number, amount: number, method: "cash" | "other", note: string | null) {
  if (amount <= 0) throw new OpError("مبلغ غير صالح");
  tx(() => {
    if (!get("SELECT 1 FROM customers WHERE id = ? AND store_id = ?", customerId, u.store_id)) throw new OpError("الزبون غير موجود");
    const id = Number(run("INSERT INTO customer_entries (store_id, customer_id, date, kind, credit, note, user_id) VALUES (?,?,?,?,?,?,?)",
      u.store_id, customerId, nowLocal(), "payment", amount, note ?? (method === "cash" ? "تسديد نقدي" : "تسديد (تحويل/شام كاش)"), u.id).lastInsertRowid);
    if (method === "cash") cashMove(u.store_id, "collection", amount, id, u.id);
  });
}
export function supplierPayment(u: User, supplierId: number, amount: number, fromDrawer: boolean, note: string | null, date: string) {
  if (amount <= 0) throw new OpError("مبلغ غير صالح");
  tx(() => {
    if (!get("SELECT 1 FROM suppliers WHERE id = ? AND store_id = ?", supplierId, u.store_id)) throw new OpError("المورد غير موجود");
    const id = Number(run("INSERT INTO supplier_entries (store_id, supplier_id, date, kind, debit, note, user_id) VALUES (?,?,?,?,?,?,?)",
      u.store_id, supplierId, date, "payment", amount, note ?? "دفعة للمورد", u.id).lastInsertRowid);
    if (fromDrawer) cashMove(u.store_id, "supplier_payment", -amount, id, u.id);
  });
}
export function addExpense(u: User, e: { category: string; description: string | null; amount: number; date: string; from_drawer: boolean }) {
  if (e.amount <= 0) throw new OpError("مبلغ غير صالح");
  tx(() => {
    const id = Number(run("INSERT INTO expenses (store_id, category, description, amount, date, from_drawer, user_id) VALUES (?,?,?,?,?,?,?)",
      u.store_id, e.category, e.description, e.amount, e.date, e.from_drawer ? 1 : 0, u.id).lastInsertRowid);
    if (e.from_drawer) cashMove(u.store_id, "expense", -e.amount, id, u.id, e.category);
  });
}
export function deleteExpense(u: User, id: number) {
  tx(() => {
    const e = get<{ amount: number; from_drawer: number }>("SELECT amount, from_drawer FROM expenses WHERE id = ? AND store_id = ?", id, u.store_id);
    if (!e) return;
    if (e.from_drawer) cashMove(u.store_id, "expense", e.amount, id, u.id, "إلغاء مصروف");
    run("DELETE FROM expenses WHERE id = ?", id);
  });
}
