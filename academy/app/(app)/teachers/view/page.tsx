"use client";
import { ShareCard } from "@/components/ShareCard";
import { RafiqCard } from "@/components/RafiqCard";
import { TeacherAccountCard } from "@/components/TeacherAccountCard";
import { useSP, usePageParams } from "@/lib/page";
import Link from "next/link";
import { notFound } from "@/lib/nav";
import { all, get, getSettings } from "@/lib/db";
import { can, requireUser } from "@/lib/auth";
import { payroll } from "@/lib/finance";
import { moneyC, monthLabel, STUDENT_STATUS, thisMonth } from "@/lib/utils";
import { Empty, Flash, PageHeader, Section, Stat, StatusBadge, TableWrap } from "@/components/ui";
import { ConfirmButton } from "@/components/client";
import TeacherForm, { type TeacherValues } from "../TeacherForm";
import { deleteTeacher, updateTeacher } from "../actions";

export default function TeacherPage() {
  const searchParams = useSP() as { ok?: string };
  const params = usePageParams();
  const user = requireUser("teachers");
  const id = Number((params).id);
  const sp = searchParams;
  const t = get<TeacherValues & { id: number }>("SELECT * FROM teachers WHERE id = ?", id);
  if (!t) notFound();
  const period = thisMonth();
  const pay = payroll(period).find((p) => p.teacher_id === id);
  const students = all<{ id: number; name: string; status: string; program: string | null; progress: string | null }>(
    "SELECT s.id, s.name, s.status, s.progress, p.name AS program FROM students s LEFT JOIN programs p ON p.id = s.program_id WHERE s.teacher_id = ? ORDER BY s.status, s.name", id);
  const editable = can(user, "teachers_edit");
  return (
    <div>
      <PageHeader title={`${t.gender === "female" ? "المعلمة" : "الأستاذ"} ${t.name}`} subtitle={t.specialty ?? undefined}
        actions={<Link href={`/reports?teacher=${id}`} className="btn-ghost">تقارير الحصص</Link>} />
      <Flash msg={sp.ok} />
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <Stat label="الطلاب النشطون" value={students.filter((s) => s.status === "active").length} />
        <Stat label={`حصص ${monthLabel(period)}`} value={pay?.sessions ?? 0} tone="blue" />
        {can(user, "finance") && <Stat label="المستحق هذا الشهر" value={moneyC(pay?.due ?? 0, t.pay_currency)} hint={`المدفوع ${moneyC(pay?.paid ?? 0, t.pay_currency)}`} tone="gold" href="/payroll" />}
      </div>
      <div className="grid gap-6 lg:grid-cols-5">
        {editable && (
          <div className="grid gap-4 md:grid-cols-2 lg:col-span-5">
            {user.role === "admin" && <TeacherAccountCard teacherId={id} name={t.name ?? ""} phone={t.phone ?? null} />}
            <ShareCard kind="teacher" refId={id} name={t.name ?? ""} phone={t.phone ?? null} />
            <RafiqCard kind="teacher" refId={id} name={t.name ?? ""} cloudId={(t as { cloud_id?: string | null }).cloud_id ?? null} phone={t.phone ?? null} gender={t.gender ?? null} />
          </div>
        )}
        <Section title="الطلاب" className="lg:col-span-2">
          {students.length === 0 ? <Empty>لا يوجد طلاب</Empty> : (
            <TableWrap><table className="table"><tbody>{students.map((s) => (
              <tr key={s.id}><td><Link href={`/students/view?id=${s.id}`} className="link">{s.name}</Link><div className="text-xs text-stone-400">{s.program ?? ""} {s.progress ? `· ${s.progress}` : ""}</div></td><td className="text-left"><StatusBadge map={STUDENT_STATUS} value={s.status} /></td></tr>
            ))}</tbody></table></TableWrap>
          )}
        </Section>
        {editable && (
          <Section title="تعديل البيانات" className="lg:col-span-3">
            <div className="p-5">
              <TeacherForm action={updateTeacher.bind(null, id)} values={t} />
              <form action={deleteTeacher.bind(null, id)} className="mt-6 border-t border-stone-100 pt-4">
                <ConfirmButton message="حذف المعلم؟ سيبقى طلابه وتقاريره لكن بدون معلم.">حذف المعلم</ConfirmButton>
              </form>
            </div>
          </Section>
        )}
      </div>
    </div>
  );
}
