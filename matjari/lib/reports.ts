import { all, get } from "./db";

export type Summary = { sales: number; count: number; pieces: number; discount: number; returns: number; netSales: number; cogs: number; gross: number; expenses: number; net: number; cash: number; other: number; debt: number; exchange: number };

export function summary(storeId: number, from: string, to: string): Summary {
  const s = get<{ t: number; c: number; n: number; d: number; cash: number; other: number; debt: number; ex: number }>(
    `SELECT COALESCE(SUM(total),0) AS t, COALESCE(SUM(cost_total),0) AS c, COUNT(*) AS n, COALESCE(SUM(discount),0) AS d,
            COALESCE(SUM(paid_cash),0) AS cash, COALESCE(SUM(paid_other),0) AS other, COALESCE(SUM(on_account),0) AS debt, COALESCE(SUM(exchange_credit),0) AS ex
       FROM sales WHERE store_id = ? AND date(date) BETWEEN ? AND ?`, storeId, from, to)!;
  const pieces = get<{ v: number }>("SELECT COALESCE(SUM(si.qty),0) AS v FROM sale_items si JOIN sales s ON s.id = si.sale_id WHERE s.store_id = ? AND date(s.date) BETWEEN ? AND ?", storeId, from, to)!.v;
  const r = get<{ t: number; c: number }>("SELECT COALESCE(SUM(total),0) AS t, COALESCE(SUM(cost_total),0) AS c FROM returns WHERE store_id = ? AND date(date) BETWEEN ? AND ?", storeId, from, to)!;
  const e = get<{ v: number }>("SELECT COALESCE(SUM(amount),0) AS v FROM expenses WHERE store_id = ? AND date BETWEEN ? AND ?", storeId, from, to)!.v;
  const netSales = s.t - r.t, cogs = s.c - r.c, gross = netSales - cogs;
  return { sales: s.t, count: s.n, pieces, discount: s.d, returns: r.t, netSales, cogs, gross, expenses: e, net: gross - e, cash: s.cash, other: s.other, debt: s.debt, exchange: s.ex };
}

export type DayRow = { day: string; sales: number; count: number; returns: number; cogs: number; expenses: number; profit: number };
export function daily(storeId: number, from: string, to: string, group: "day" | "month" = "day"): DayRow[] {
  const k = group === "day" ? "date(date)" : "substr(date,1,7)";
  const m = new Map<string, DayRow>();
  const row = (d: string) => m.get(d) ?? (m.set(d, { day: d, sales: 0, count: 0, returns: 0, cogs: 0, expenses: 0, profit: 0 }), m.get(d)!);
  for (const x of all<{ d: string; t: number; c: number; n: number }>(`SELECT ${k} AS d, SUM(total) AS t, SUM(cost_total) AS c, COUNT(*) AS n FROM sales WHERE store_id = ? AND date(date) BETWEEN ? AND ? GROUP BY d`, storeId, from, to)) {
    const r = row(x.d); r.sales += x.t; r.cogs += x.c; r.count += x.n;
  }
  for (const x of all<{ d: string; t: number; c: number }>(`SELECT ${k} AS d, SUM(total) AS t, SUM(cost_total) AS c FROM returns WHERE store_id = ? AND date(date) BETWEEN ? AND ? GROUP BY d`, storeId, from, to)) {
    const r = row(x.d); r.returns += x.t; r.cogs -= x.c;
  }
  for (const x of all<{ d: string; v: number }>(`SELECT ${k} AS d, SUM(amount) AS v FROM expenses WHERE store_id = ? AND date BETWEEN ? AND ? GROUP BY d`, storeId, from, to)) {
    row(x.d).expenses += x.v;
  }
  for (const r of m.values()) r.profit = r.sales - r.returns - r.cogs - r.expenses;
  return [...m.values()].sort((a, b) => b.day.localeCompare(a.day));
}

export function topProducts(storeId: number, from: string, to: string, limit = 15) {
  return all<{ name: string; product_id: number | null; qty: number; revenue: number; profit: number }>(
    `SELECT si.name, v.product_id, SUM(si.qty - si.returned_qty) AS qty, SUM((si.qty - si.returned_qty) * si.price) AS revenue,
            SUM((si.qty - si.returned_qty) * (si.price - si.cost)) AS profit
       FROM sale_items si JOIN sales s ON s.id = si.sale_id LEFT JOIN variants v ON v.id = si.variant_id
      WHERE s.store_id = ? AND date(s.date) BETWEEN ? AND ? GROUP BY si.name HAVING SUM(si.qty - si.returned_qty) > 0 ORDER BY qty DESC, revenue DESC LIMIT ?`, storeId, from, to, limit);
}
export function topVariants(storeId: number, from: string, to: string, limit = 10) {
  return all<{ name: string; size: string | null; color: string | null; qty: number }>(
    `SELECT si.name, si.size, si.color, SUM(si.qty - si.returned_qty) AS qty FROM sale_items si JOIN sales s ON s.id = si.sale_id
      WHERE s.store_id = ? AND date(s.date) BETWEEN ? AND ? GROUP BY si.name, si.size, si.color HAVING SUM(si.qty - si.returned_qty) > 0 ORDER BY qty DESC LIMIT ?`, storeId, from, to, limit);
}
export function byCategory(storeId: number, from: string, to: string) {
  return all<{ category: string; qty: number; revenue: number; profit: number }>(
    `SELECT COALESCE(c.name,'بدون قسم') AS category, SUM(si.qty - si.returned_qty) AS qty, SUM((si.qty - si.returned_qty) * si.price) AS revenue,
            SUM((si.qty - si.returned_qty) * (si.price - si.cost)) AS profit
       FROM sale_items si JOIN sales s ON s.id = si.sale_id LEFT JOIN variants v ON v.id = si.variant_id LEFT JOIN products p ON p.id = v.product_id LEFT JOIN categories c ON c.id = p.category_id
      WHERE s.store_id = ? AND date(s.date) BETWEEN ? AND ? GROUP BY category ORDER BY revenue DESC`, storeId, from, to);
}
export function slowMovers(storeId: number, from: string, to: string, limit = 15) {
  return all<{ id: number; name: string; qty: number; value: number; last_sale: string | null }>(
    `SELECT p.id, p.name, SUM(MAX(v.qty,0)) AS qty, SUM(MAX(v.qty,0) * v.cost) AS value,
            (SELECT MAX(s.date) FROM sale_items si JOIN sales s ON s.id = si.sale_id JOIN variants x ON x.id = si.variant_id WHERE x.product_id = p.id) AS last_sale
       FROM products p JOIN variants v ON v.product_id = p.id
      WHERE p.store_id = ? AND p.active = 1 AND NOT EXISTS (
            SELECT 1 FROM sale_items si JOIN sales s ON s.id = si.sale_id JOIN variants x ON x.id = si.variant_id WHERE x.product_id = p.id AND date(s.date) BETWEEN ? AND ?)
      GROUP BY p.id HAVING SUM(MAX(v.qty,0)) > 0 ORDER BY value DESC LIMIT ?`, storeId, from, to, limit);
}
export function byCashier(storeId: number, from: string, to: string) {
  return all<{ name: string; n: number; total: number; discount: number }>(
    `SELECT u.name, COUNT(*) AS n, SUM(s.total) AS total, SUM(s.discount) AS discount FROM sales s JOIN users u ON u.id = s.user_id
      WHERE s.store_id = ? AND date(s.date) BETWEEN ? AND ? GROUP BY u.id ORDER BY total DESC`, storeId, from, to);
}
export function expensesByCat(storeId: number, from: string, to: string) {
  return all<{ category: string; v: number }>("SELECT category, SUM(amount) AS v FROM expenses WHERE store_id = ? AND date BETWEEN ? AND ? GROUP BY category ORDER BY v DESC", storeId, from, to);
}
export function stockValue(storeId: number) {
  return get<{ pieces: number; cost: number; retail: number }>(
    `SELECT COALESCE(SUM(MAX(v.qty,0)),0) AS pieces, COALESCE(SUM(MAX(v.qty,0)*v.cost),0) AS cost, COALESCE(SUM(MAX(v.qty,0)*v.price),0) AS retail
       FROM variants v JOIN products p ON p.id = v.product_id WHERE v.store_id = ? AND v.active = 1 AND p.active = 1`, storeId)!;
}
export function receivables(storeId: number) {
  return get<{ v: number }>("SELECT COALESCE(SUM(b),0) AS v FROM (SELECT SUM(debit-credit) AS b FROM customer_entries WHERE store_id = ? GROUP BY customer_id HAVING b > 0)", storeId)!.v;
}
export function payables(storeId: number) {
  return get<{ v: number }>("SELECT COALESCE(SUM(b),0) AS v FROM (SELECT SUM(credit-debit) AS b FROM supplier_entries WHERE store_id = ? GROUP BY supplier_id HAVING b > 0)", storeId)!.v;
}
