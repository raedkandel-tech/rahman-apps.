import * as XLSX from "xlsx";
import { shareFile } from "./sqlite";
import { debts, usedCurs, walletBalances } from "@/lib/db";
import { spendByCategory, txList } from "@/lib/data";
import { CURRENCIES, TX_TYPES, monthEnd, thisMonth } from "@/lib/utils";

export function exportExcel(q: { y?: string; m?: string }) {
  const y = q.y ?? null, m = q.m || thisMonth();
  const from = y ? `${y}-01-01` : `${m}-01`, to = y ? `${y}-12-31` : monthEnd(m);
  const rows = txList("t.date BETWEEN ? AND ?", from, to).reverse().map((t) => ({
    "التاريخ": t.date, "النوع": TX_TYPES[t.type]?.label ?? t.type, "البند": t.category ?? (t.person ? `دين: ${t.person}` : t.to_wallet ? `إلى ${t.to_wallet}` : ""),
    "المبلغ": t.type === "income" || t.type === "debt_in" ? t.amount : -t.amount, "العملة": CURRENCIES[t.cur]?.label ?? t.cur, "المحفظة": t.wallet ?? "", "ملاحظة": t.note ?? "",
  }));
  const wb = XLSX.utils.book_new();
  wb.Workbook = { Views: [{ RTL: true }] };
  const add = (name: string, data: Record<string, unknown>[]) => {
    const ws = XLSX.utils.json_to_sheet(data.length ? data : [{ "": "لا توجد بيانات" }]);
    ws["!cols"] = Object.keys(data[0] ?? { a: 1 }).map(() => ({ wch: 18 }));
    XLSX.utils.book_append_sheet(wb, ws, name);
  };
  add("الحركات", rows);
  const curs = usedCurs();
  add("المصاريف حسب البند", curs.flatMap((cur) => spendByCategory(from, to, "expense", cur).map((c) => ({ "البند": c.name, "العملة": CURRENCIES[cur].label, "عدد": c.n, "المبلغ": c.v }))));
  add("الدخل حسب المصدر", curs.flatMap((cur) => spendByCategory(from, to, "income", cur).map((c) => ({ "المصدر": c.name, "العملة": CURRENCIES[cur].label, "المبلغ": c.v }))));
  add("المحافظ", walletBalances().map((w) => ({ "المحفظة": w.name, "العملة": CURRENCIES[w.currency]?.label ?? w.currency, "الرصيد": w.balance })));
  add("الديون", debts().map((d) => ({ "الشخص": d.person, "النوع": d.direction === "lent" ? "لي" : "علي", "العملة": CURRENCIES[d.currency]?.label ?? d.currency, "الأصل": d.total, "المسدد": d.paid, "المتبقي": d.remaining, "الحالة": d.closed ? "مسدد" : "مفتوح" })));
  const buf = XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
  return shareFile(buf, `hisabati-${y ?? m}.xlsx`, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
}
