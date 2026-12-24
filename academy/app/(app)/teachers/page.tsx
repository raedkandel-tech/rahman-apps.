"use client";
import { useSP } from "@/lib/page";
import Link from "next/link";
import { all, getSettings } from "@/lib/db";
import { can, requireUser } from "@/lib/auth";
import { moneyC, thisMonth, waLink } from "@/lib/utils";
import { Badge, Empty, Flash, PageHeader, TableWrap } from "@/components/ui";
import { I } from "@/components/icons";
import { ExcelBar } from "@/components/ExcelTools";
import TeacherForm from "./TeacherForm";
import { createTeacher } from "./actions";

export default function Teachers() {
  const searchParams = useSP() as { ok?: string };
  const user = requireUser("teachers");
  const money = can(user, "finance");
  const sp = searchParams;
  void getSettings;
  const rows = all<{ id: number; name: string; gender: string; phone: string | null; specialty: string | null; pay_type: string; pay_rate: number; pay_currency: string; status: string; students: number; sessions: number }>(
    `SELECT t.*, (SELECT COUNT(*) FROM students s WHERE s.teacher_id = t.id AND s.status='active') AS students,
            (SELECT COUNT(*) FROM session_reports r WHERE r.teacher_id = t.id AND substr(r.date,1,7) = ? AND r.attendance IN ('present','absent')) AS sessions
       FROM teachers t ORDER BY t.status, t.name`, thisMonth());
  const editable = can(user, "teachers_edit");
  return (
    <div>
      <PageHeader title="المعلمون والمعلمات" subtitle={`${rows.filter((r) => r.status === "active").length} على رأس العمل`}
        actions={<ExcelBar ids={["teachers"]} />} />
      <Flash msg={sp.ok} />
      {editable && (
        <details className="card mb-6 group">
          <summary className="flex cursor-pointer list-none items-center gap-2 px-5 py-4 font-bold text-brand-800">{I.plus} إضافة معلم/ة</summary>
          <div className="border-t border-stone-100 p-5"><TeacherForm action={createTeacher} /></div>
        </details>
      )}
      <div className="card overflow-hidden">
        {rows.length === 0 ? <Empty>لم يُضف أي معلم بعد</Empty> : (
          <TableWrap><table className="table">
            <thead><tr><th>الاسم</th><th>التخصص</th><th>الطلاب النشطون</th><th>حصص هذا الشهر</th>{money && <th>الأجر</th>}<th>الحالة</th><th></th></tr></thead>
            <tbody>{rows.map((t) => {
              const wa = waLink(t.phone);
              return (
                <tr key={t.id}>
                  <td><Link href={`/teachers/view?id=${t.id}`} className="link">{t.gender === "female" ? "المعلمة " : "الأستاذ "}{t.name}</Link></td>
                  <td>{t.specialty ?? "—"}</td>
                  <td className="tabular-nums">{t.students}</td>
                  <td className="tabular-nums">{t.sessions}</td>
                  {money && <td className="tabular-nums">{moneyC(t.pay_rate, t.pay_currency)} <span className="text-xs text-stone-400">{t.pay_type === "monthly" ? "/شهر" : "/حصة"}</span></td>}
                  <td>{t.status === "active" ? <Badge tone="green">على رأس العمل</Badge> : <Badge>متوقف</Badge>}</td>
                  <td className="text-left">{wa && <a href={wa} target="_blank" className="btn-ghost btn-sm text-emerald-700">{I.whatsapp}</a>}</td>
                </tr>);
            })}</tbody>
          </table></TableWrap>
        )}
      </div>
    </div>
  );
}
