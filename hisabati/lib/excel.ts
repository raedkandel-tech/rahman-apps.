import * as XLSX from "xlsx";
import { shareFile } from "./sqlite";
import { debts, walletBalances } from "@/lib/db";
import { spendByCategory, txList } from "@/lib/data";
import { TX_TYPES, monthEnd, thisMonth } from "@/lib/utils";

export function exportExcel(q: { y?: string; m?: string }) {
  const y = q.y ?? null, m = q.m || thisMonth();
  const from = y ? `${y}-01-01` : `${m}-01`, to = y ? `${y}-12-31` : monthEnd(m);
  const rows = txList("t.date BETWEEN ? AND ?", from, to).reverse().map((t) => ({
    "التاريخ": t.date, "النوع": TX_TYPES[t.type]?.label ?? t.type, "البند": t.category ?? (t.person ? `دين: ${t.person}` : t.to_wallet ? `إلى ${t.to_wallet}` : ""),
    "المبلغ": t.type === "income" || t.type === "debt_in" ? t.amount : -t.amount, "المحفظة": t.wallet ?? "", "ملاحظة": t.note ?? "",
  }));
  const wb = XLSX.utils.book_new();
  wb.Workbook = { Views: [{ RTL: true }] };
  const add = (name: string, data: Record<string, unknown>[]) => {
    const ws = XLSX.utils.json_to_sheet(data.length ? data : [{ "": "لا توجد بيانات" }]);
    ws["!cols"] = Object.keys(data[0] ?? { a: 1 }).map(() => ({ wch: 18 }));
    XLSX.utils.book_append_sheet(wb, ws, name);
  };
  add("الحركات", rows);
  add("المصاريف حسب البند", spendByCategory(from, to).map((c) => ({ "البند": c.name, "عدد": c.n, "المبلغ": c.v, "الميزانية الشهرية": c.budget ?? "" })));
  add("الدخل حسب المصدر", spendByCategory(from, to, "income").map((c) => ({ "المصدر": c.name, "المبلغ": c.v })));
  add("المحافظ", walletBalances().map((w) => ({ "المحفظة": w.name, "الرصيد": w.balance })));
  add("الديون", debts().map((d) => ({ "الشخص": d.person, "النوع": d.direction === "lent" ? "لي" : "علي", "الأصل": d.total, "المسدد": d.paid, "المتبقي": d.remaining, "الحالة": d.closed ? "مسدد" : "مفتوح" })));
  const buf = XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
  return shareFile(buf, `hisabati-${y ?? m}.xlsx`, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
}
