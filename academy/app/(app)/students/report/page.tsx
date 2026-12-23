"use client";
import Link from "next/link";
import { useSP } from "@/lib/page";
import { notFound } from "@/lib/nav";
import { get } from "@/lib/db";
import { can, requireUser } from "@/lib/auth";
import { monthLabel, shiftMonth, thisMonth, waLink } from "@/lib/utils";
import { monthlyReport, reportText } from "@/lib/report";
import { MonthlyReport } from "@/components/MonthlyReport";
import { AutoSubmitSelect, PrintButton } from "@/components/client";
import { I } from "@/components/icons";

export default function StudentReport() {
  const sp = useSP() as { id?: string; month?: string; fees?: string };
  const user = requireUser("students");
  const id = Number(sp.id);
  const st = get<{ teacher_id: number | null; circle_id: number | null; phone: string | null }>("SELECT teacher_id, circle_id, phone FROM students WHERE id = ?", id);
  if (!st) notFound();
  if (user.role === "teacher" && st.teacher_id !== user.teacher_id && !get("SELECT 1 FROM circle_teachers WHERE circle_id = ? AND teacher_id = ?", st.circle_id ?? -1, user.teacher_id ?? -1)) notFound();
  const month = /^\d{4}-\d{2}$/.test(sp.month ?? "") ? sp.month! : thisMonth();
  const fin = can(user, "finance");
  const withFees = fin && sp.fees !== "0";
  const r = monthlyReport(id, month, withFees)!;
  const months = Array.from({ length: 12 }, (_, i) => shiftMonth(thisMonth(), -i));
  const wa = waLink(st.phone, reportText(r, monthLabel(month)));
  return (
    <div>
      <div className="no-print mb-5 flex flex-wrap items-center justify-between gap-3">
        <Link href={`/students/view?id=${id}`} className="link text-sm">→ العودة لملف الطالب</Link>
        <form className="flex flex-wrap items-center gap-2">
          <input type="hidden" name="id" value={id} />
          <AutoSubmitSelect name="month" defaultValue={month} className="input">{months.map((m) => <option key={m} value={m}>{monthLabel(m)}</option>)}</AutoSubmitSelect>
          {fin && <AutoSubmitSelect name="fees" defaultValue={withFees ? "1" : "0"} className="input"><option value="1">مع الرسوم</option><option value="0">بدون الرسوم</option></AutoSubmitSelect>}
          {wa && <a href={wa} target="_blank" className="btn-ghost text-emerald-700">{I.whatsapp} ملخص واتساب</a>}
          <PrintButton label="حفظ PDF / طباعة" />
        </form>
      </div>
      <MonthlyReport r={r} />
    </div>
  );
}
