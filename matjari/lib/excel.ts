import * as XLSX from "xlsx";
import { all } from "@/lib/db";
import { can, currentUser } from "@/lib/auth";
import { shareFile } from "./sqlite";
import { byCategory, daily, summary, topProducts } from "@/lib/reports";
import { thisMonth, today } from "@/lib/utils";

function book(sheets: [string, Record<string, unknown>[]][]) {
  const wb = XLSX.utils.book_new();
  wb.Workbook = { Views: [{ RTL: true }] };
  for (const [name, rows] of sheets) {
    const ws = XLSX.utils.json_to_sheet(rows.length ? rows : [{ "": "لا توجد بيانات" }]);
    ws["!cols"] = Object.keys(rows[0] ?? { a: 1 }).map((k) => ({ wch: Math.max(12, k.length + 4) }));
    XLSX.utils.book_append_sheet(wb, ws, name.slice(0, 31));
  }
  return XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
}

export function exportExcel(query: string) {
  const u = currentUser();
  if (!u) return;
  const q = new URLSearchParams(query);
  const type = q.get("type") ?? "";
  const from = q.get("from") || `${thisMonth()}-01`, to = q.get("to") || today();
  const sid = u.store_id;
  const seeCost = can(u, "see_cost");
  let sheets: [string, Record<string, unknown>[]][] = [];
  let name = type;

  if (type === "template") {
    sheets = [["الأصناف", [
      { "الاسم": "قميص كتان", "القسم": "قمصان", "الماركة": "", "المقاس": "M", "اللون": "أبيض", "الكمية": 3, "سعر الشراء": 95000, "سعر البيع": 145000, "الباركود": "" },
      { "الاسم": "قميص كتان", "القسم": "قمصان", "الماركة": "", "المقاس": "L", "اللون": "أبيض", "الكمية": 2, "سعر الشراء": 95000, "سعر البيع": 145000, "الباركود": "" },
      { "الاسم": "حزام جلد", "القسم": "إكسسوارات", "الماركة": "", "المقاس": "", "اللون": "بني", "الكمية": 5, "سعر الشراء": 30000, "سعر البيع": 55000, "الباركود": "6281234567890" },
    ]]];
    name = "نموذج-استيراد-الأصناف";
  } else if (type === "stock") {
    if (!can(u, "products")) return alert("غير مسموح");
    sheets = [["المخزون", all<Record<string, unknown>>(
      `SELECT p.name AS "الاسم", c.name AS "القسم", p.brand AS "الماركة", v.size AS "المقاس", v.color AS "اللون", v.qty AS "الكمية",
              ${seeCost ? `v.cost AS "سعر الشراء",` : ""} v.price AS "سعر البيع", v.barcode AS "الباركود"${seeCost ? `, ROUND(MAX(v.qty,0)*v.cost) AS "قيمة التكلفة"` : ""}
         FROM variants v JOIN products p ON p.id = v.product_id LEFT JOIN categories c ON c.id = p.category_id
        WHERE v.store_id = ? AND v.active = 1 AND p.active = 1 ORDER BY c.name, p.name, v.color, v.size`, sid)]];
    name = `المخزون-${today()}`;
  } else if (type === "sales") {
    if (!can(u, "reports")) return alert("غير مسموح");
    sheets = [
      ["الفواتير", all(`SELECT s.number AS "الرقم", s.date AS "التاريخ", c.name AS "الزبون", s.subtotal AS "المجموع", s.discount AS "الخصم", s.total AS "الإجمالي",
              s.paid_cash AS "نقدي", s.paid_other AS "شام كاش/بطاقة", s.on_account AS "دين", s.exchange_credit AS "استبدال", s.cost_total AS "التكلفة", s.total - s.cost_total AS "الربح", us.name AS "الكاشير"
         FROM sales s LEFT JOIN customers c ON c.id = s.customer_id LEFT JOIN users us ON us.id = s.user_id WHERE s.store_id = ? AND date(s.date) BETWEEN ? AND ? ORDER BY s.id`, sid, from, to)],
      ["تفاصيل الأصناف", all(`SELECT s.number AS "الفاتورة", s.date AS "التاريخ", si.name AS "الصنف", si.size AS "المقاس", si.color AS "اللون", si.qty AS "الكمية", si.returned_qty AS "المرتجع", si.price AS "السعر", si.total AS "المجموع"
         FROM sale_items si JOIN sales s ON s.id = si.sale_id WHERE s.store_id = ? AND date(s.date) BETWEEN ? AND ? ORDER BY s.id`, sid, from, to)],
    ];
    name = `المبيعات-${from}-${to}`;
  } else if (type === "customers") {
    if (!can(u, "customers")) return alert("غير مسموح");
    sheets = [["الزبائن", all(`SELECT c.name AS "الاسم", c.phone AS "الهاتف", COALESCE((SELECT SUM(debit-credit) FROM customer_entries e WHERE e.customer_id = c.id),0) AS "الدين",
              (SELECT COALESCE(SUM(total),0) FROM sales WHERE customer_id = c.id) AS "مجموع المشتريات" FROM customers c WHERE c.store_id = ? ORDER BY 3 DESC`, sid)]];
    name = `الزبائن-${today()}`;
  } else if (type === "report") {
    if (!can(u, "reports")) return alert("غير مسموح");
    const s = summary(sid, from, to);
    sheets = [
      ["الملخص", [{ "البند": "إجمالي المبيعات", "القيمة": s.sales }, { "البند": "المرتجعات", "القيمة": s.returns }, { "البند": "صافي المبيعات", "القيمة": s.netSales },
        { "البند": "تكلفة البضاعة", "القيمة": s.cogs }, { "البند": "مجمل الربح", "القيمة": s.gross }, { "البند": "المصاريف", "القيمة": s.expenses }, { "البند": "صافي الربح", "القيمة": s.net },
        { "البند": "عدد الفواتير", "القيمة": s.count }, { "البند": "القطع المباعة", "القيمة": s.pieces }]],
      ["يومي", daily(sid, from, to).reverse().map((d) => ({ "اليوم": d.day, "الفواتير": d.count, "المبيعات": d.sales, "المرتجعات": d.returns, "التكلفة": d.cogs, "المصاريف": d.expenses, "الربح": d.profit }))],
      ["الأكثر مبيعاً", topProducts(sid, from, to, 50).map((t) => ({ "الصنف": t.name, "القطع": t.qty, "المبيعات": t.revenue, "الربح": t.profit }))],
      ["الأقسام", byCategory(sid, from, to).map((c) => ({ "القسم": c.category, "القطع": c.qty, "المبيعات": c.revenue, "الربح": c.profit }))],
      ["المصاريف", all(`SELECT date AS "التاريخ", category AS "البند", description AS "البيان", amount AS "المبلغ" FROM expenses WHERE store_id = ? AND date BETWEEN ? AND ? ORDER BY date`, sid, from, to)],
    ];
    name = `تقرير-${from}-${to}`;
  } else return alert("غير مسموح");

  void name;
  return shareFile(book(sheets), `matjari-${type}-${today()}.xlsx`, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
}
