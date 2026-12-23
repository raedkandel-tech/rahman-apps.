import * as XLSX from "xlsx";
import { all } from "@/lib/db";
import { currentUser, can } from "@/lib/auth";
import { shareFile } from "./sqlite";
import { INVOICE_SELECT, type InvoiceRow, monthTotals } from "@/lib/finance";
import { ATTENDANCE, curOf, INVOICE_STATUS, monthLabel, STUDENT_STATUS, sym } from "@/lib/utils";

export function exportExcel(query: string) {
  const u = currentUser();
  if (!can(u, "finance")) return alert("غير مسموح");
  const url = { searchParams: new URLSearchParams(query) };
  const type = url.searchParams.get("type");
  const period = url.searchParams.get("period");
  let rows: Record<string, unknown>[] = [];
  let title = "export";

  if (type === "students") {
    title = "الطلاب";
    rows = all<Record<string, unknown>>(`SELECT s.*, p.name AS program, t.name AS teacher FROM students s LEFT JOIN programs p ON p.id = s.program_id LEFT JOIN teachers t ON t.id = s.teacher_id ORDER BY s.name`)
      .map((s) => ({ "الاسم": s.name, "الهاتف": s.phone, "ولي الأمر": s.guardian_name, "الدولة": s.country, "البرنامج": s.program, "المعلم": s.teacher,
        "الرسوم": s.monthly_fee, "الخصم": s.discount, "الحالة": STUDENT_STATUS[s.status as string]?.label, "تاريخ الالتحاق": s.join_date, "التقدم": s.progress, "ملاحظات": s.notes }));
  } else if (type === "invoices") {
    title = "الفواتير";
    rows = all<InvoiceRow>(`${INVOICE_SELECT} ${period ? "WHERE i.period = ?" : ""} ORDER BY i.period DESC, s.name`, ...(period ? [period] : []))
      .map((i) => ({ "رقم الفاتورة": i.number, "الطالب": i.student_name, "الشهر": monthLabel(i.period), "المبلغ": i.amount, "الخصم": i.discount,
        "الصافي": i.net, "المدفوع": i.paid, "المتبقي": i.status === "cancelled" ? 0 : i.balance, "العملة": sym(i.currency), "الاستحقاق": i.due_date, "الحالة": INVOICE_STATUS[i.status]?.label }));
  } else if (type === "payments") {
    title = "المقبوضات";
    rows = all<Record<string, unknown>>(`SELECT p.*, s.name AS student, i.number AS inv FROM payments p JOIN students s ON s.id = p.student_id LEFT JOIN invoices i ON i.id = p.invoice_id ${period ? "WHERE substr(p.date,1,7) = ?" : ""} ORDER BY p.date`, ...(period ? [period] : []))
      .map((p) => ({ "سند القبض": p.receipt_no, "التاريخ": p.date, "الطالب": p.student, "الفاتورة": p.inv, "الطريقة": p.method, "المرجع": p.reference, "المبلغ": p.amount, "العملة": sym(p.currency as string) }));
  } else if (type === "expenses") {
    title = "المصروفات";
    rows = all<Record<string, unknown>>(`SELECT e.*, t.name AS teacher FROM expenses e LEFT JOIN teachers t ON t.id = e.teacher_id ${period ? "WHERE substr(e.date,1,7) = ?" : ""} ORDER BY e.date`, ...(period ? [period] : []))
      .map((e) => ({ "التاريخ": e.date, "البند": e.category, "الوصف": e.description, "المعلم": e.teacher, "الطريقة": e.method, "المبلغ": e.amount, "العملة": sym(e.currency as string) }));
  } else if (type === "pnl") {
    const year = url.searchParams.get("year") ?? String(new Date().getFullYear());
    title = `قائمة الدخل ${year}`;
    const C = curOf(url.searchParams.get("cur"));
    title = `قائمة الدخل ${year} ${sym(C)}`;
    rows = Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, "0")}`).map((m) => {
      const t = monthTotals(m, C);
      return { "الشهر": monthLabel(m), "المفوتر": t.billed, "المقبوضات": t.income, "المصروفات": t.expenses, "صافي الربح": t.net, "العملة": sym(C) };
    });
  } else if (type === "reports") {
    title = "تقارير الحصص";
    rows = all<Record<string, unknown>>("SELECT r.*, s.name AS student, t.name AS teacher FROM session_reports r JOIN students s ON s.id = r.student_id LEFT JOIN teachers t ON t.id = r.teacher_id ORDER BY r.date DESC")
      .map((r) => ({ "التاريخ": r.date, "الطالب": r.student, "المعلم": r.teacher, "الحضور": ATTENDANCE[r.attendance as string]?.label, "الدرس": r.lesson, "الحفظ": r.memorization, "آيات الحفظ": r.mem_ayat ?? "", "المراجعة": r.revision, "آيات المراجعة": r.rev_ayat ?? "", "التقييم": r.rating, "ملاحظات": r.notes }));
  } else return alert("غير مسموح");

  const ws = XLSX.utils.json_to_sheet(rows);
  ws["!cols"] = Object.keys(rows[0] ?? {}).map(() => ({ wch: 18 }));
  const wb = XLSX.utils.book_new();
  wb.Workbook = { Views: [{ RTL: true }] };
  XLSX.utils.book_append_sheet(wb, ws, title.slice(0, 30));
  const buf = XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
  void title;
  return shareFile(buf, `academy-${type}${period ? "-" + period : ""}.xlsx`, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
}
