"use client";
import { useSP, usePageParams } from "@/lib/page";
import Link from "next/link";
import { notFound } from "@/lib/nav";
import { all, get } from "@/lib/db";
import { can, requireUser } from "@/lib/auth";
import { CIRCLE_GENDER, CIRCLE_STATUS, STUDENT_STATUS } from "@/lib/utils";
import { Empty, Flash, PageHeader, Section, Stat, StatusBadge, TableWrap } from "@/components/ui";
import { ConfirmButton, SubmitButton } from "@/components/client";
import CircleForm, { type CircleValues } from "../CircleForm";
import { addStudentsToCircle, deleteCircle, removeFromCircle, updateCircle } from "../actions";

export default function CirclePage() {
  const sp = useSP() as { ok?: string };
  const id = Number(usePageParams().id);
  const user = requireUser("circles");
  const c = get<CircleValues & { id: number; program: string | null }>("SELECT c.*, p.name AS program FROM circles c LEFT JOIN programs p ON p.id = c.program_id WHERE c.id = ?", id);
  if (!c) notFound();
  const teachers = all<{ id: number; name: string; gender: string; phone: string | null }>(
    "SELECT t.id, t.name, t.gender, t.phone FROM circle_teachers ct JOIN teachers t ON t.id = ct.teacher_id WHERE ct.circle_id = ? ORDER BY t.name", id);
  if (user.role === "teacher" && !teachers.some((t) => t.id === user.teacher_id)) notFound();
  const students = all<{ id: number; name: string; status: string; teacher: string | null; progress: string | null }>(
    `SELECT s.id, s.name, s.status, s.progress, t.name AS teacher FROM students s LEFT JOIN teachers t ON t.id = s.teacher_id
      WHERE s.circle_id = ? ORDER BY s.status, s.name`, id);
  const editable = can(user, "circles_edit");
  const canMove = can(user, "students_edit");
  const others = canMove ? all<{ id: number; name: string; circle: string | null }>(
    `SELECT s.id, s.name, c.name AS circle FROM students s LEFT JOIN circles c ON c.id = s.circle_id
      WHERE (s.circle_id IS NULL OR s.circle_id <> ?) AND s.status IN ('active','trial')
      ${c.program_id ? "ORDER BY (s.program_id = " + Number(c.program_id) + ") DESC, s.circle_id IS NOT NULL, s.name" : "ORDER BY s.circle_id IS NOT NULL, s.name"}`, id) : [];
  const programs = all<{ id: number; name: string }>("SELECT id, name FROM programs ORDER BY name");
  const allTeachers = all<{ id: number; name: string; gender: string; status: string }>("SELECT id, name, gender, status FROM teachers ORDER BY status, name");
  const activeCount = students.filter((s) => s.status === "active" || s.status === "trial").length;
  return (
    <div>
      <PageHeader title={c.name!} subtitle={[c.program, c.level && `المستوى: ${c.level}`, CIRCLE_GENDER[c.gender ?? "mixed"]].filter(Boolean).join(" · ")}
        actions={<Link href="/circles" className="btn-ghost">كل الحلقات</Link>} />
      <Flash msg={sp.ok} />
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <Stat label="الطلاب" value={c.capacity ? `${activeCount} / ${c.capacity}` : activeCount} />
        <Stat label="المعلمون" value={teachers.length} tone="blue" />
        <Stat label="المواعيد" value={[c.days, c.time].filter(Boolean).join(" · ") || "—"} tone="gold" />
      </div>
      <div className="grid gap-6 lg:grid-cols-5">
        <div className="space-y-6 lg:col-span-2">
          <Section title="المعلمون">
            {teachers.length === 0 ? <Empty>لا يوجد معلم لهذه الحلقة</Empty> : (
              <ul className="divide-y divide-stone-100">{teachers.map((t) => (
                <li key={t.id} className="px-5 py-3"><Link href={can(user, "teachers") ? `/teachers/view?id=${t.id}` : "#"} className="link">{t.gender === "female" ? "المعلمة " : "الأستاذ "}{t.name}</Link></li>
              ))}</ul>
            )}
          </Section>
          <Section title={`طلاب الحلقة (${students.length})`}>
            {students.length === 0 ? <Empty>لا يوجد طلاب في هذه الحلقة</Empty> : (
              <TableWrap><table className="table"><tbody>{students.map((s) => (
                <tr key={s.id}>
                  <td><Link href={`/students/view?id=${s.id}`} className="link">{s.name}</Link><div className="text-xs text-stone-400">{s.teacher ? `مع ${s.teacher}` : ""}{s.progress ? ` · ${s.progress}` : ""}</div></td>
                  <td className="text-left"><StatusBadge map={STUDENT_STATUS} value={s.status} /></td>
                  {canMove && <td className="w-10"><form action={removeFromCircle.bind(null, id, s.id)}><button className="btn-ghost btn-sm text-red-600" title="إخراج من الحلقة">✕</button></form></td>}
                </tr>
              ))}</tbody></table></TableWrap>
            )}
            {canMove && others.length > 0 && (
              <details className="border-t border-stone-100">
                <summary className="cursor-pointer px-5 py-3 text-sm font-semibold text-brand-800">+ إضافة طلاب إلى الحلقة</summary>
                <form action={addStudentsToCircle.bind(null, id)} className="px-5 pb-4">
                  <div className="max-h-64 space-y-1 overflow-y-auto">
                    {others.map((s) => (
                      <label key={s.id} className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-stone-50">
                        <input type="checkbox" name="student_ids" value={s.id} className="size-4 accent-brand-700" />
                        <span>{s.name}</span>{s.circle && <span className="text-xs text-stone-400">(حالياً في {s.circle})</span>}
                      </label>
                    ))}
                  </div>
                  <div className="mt-3"><SubmitButton className="btn-primary btn-sm">إضافة المحددين</SubmitButton></div>
                </form>
              </details>
            )}
          </Section>
        </div>
        {editable && (
          <Section title="تعديل الحلقة" className="lg:col-span-3">
            <div className="p-5">
              <CircleForm action={updateCircle.bind(null, id)} values={c} programs={programs} teachers={allTeachers} selected={teachers.map((t) => t.id)} />
              <form action={deleteCircle.bind(null, id)} className="mt-6 border-t border-stone-100 pt-4">
                <ConfirmButton message="حذف الحلقة؟ سيبقى طلابها لكن بدون حلقة.">حذف الحلقة</ConfirmButton>
              </form>
            </div>
          </Section>
        )}
      </div>
      <p className="mt-4 text-xs text-stone-400">الحالة: {CIRCLE_STATUS[c.status ?? "active"]?.label}</p>
    </div>
  );
}
