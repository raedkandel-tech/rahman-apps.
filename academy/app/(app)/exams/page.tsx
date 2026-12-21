"use client";
import { useSP } from "@/lib/page";
import Link from "next/link";
import { all, getSettings } from "@/lib/db";
import { can, requireUser } from "@/lib/auth";
import { dateLabel, EXAM_STATUS, RATINGS, today, waLink } from "@/lib/utils";
import { Empty, Field, Flash, PageHeader, Section, StatusBadge, TableWrap } from "@/components/ui";
import { ConfirmButton, SubmitButton } from "@/components/client";
import { I } from "@/components/icons";
import { ExcelBar } from "@/components/ExcelTools";
import { createExam, deleteExam, recordResult } from "./actions";

type Exam = { id: number; title: string; part: string | null; examiner: string | null; date: string; time: string | null; status: string; score: number | null; grade: string | null; notes: string | null; student: string; student_id: number; phone: string | null };

export default function Exams() {
  const searchParams = useSP() as { ok?: string };
  const user = requireUser("exams");
  const sp = searchParams;
  const s = getSettings();
  const tf = user.role === "teacher" ? user.teacher_id ?? -1 : null;
  const q = (cond: string) => all<Exam>(
    `SELECT e.*, s.name AS student, s.phone FROM exams e JOIN students s ON s.id = e.student_id WHERE ${cond} ${tf !== null ? "AND s.teacher_id = ?" : ""} ORDER BY e.date ${cond.includes("scheduled") ? "ASC" : "DESC"} LIMIT 200`,
    ...(tf !== null ? [tf] : []));
  const upcoming = q("e.status IN ('scheduled','postponed')");
  const done = q("e.status IN ('passed','failed')");
  const students = all<{ id: number; name: string }>(`SELECT id, name FROM students WHERE status IN ('active','trial') ${tf !== null ? "AND teacher_id = ?" : ""} ORDER BY name`, ...(tf !== null ? [tf] : []));
  const teachers = all<{ name: string }>("SELECT name FROM teachers WHERE status='active' ORDER BY name");

  return (
    <div>
      <PageHeader title="اختبارات السبر" subtitle="جدولة الاختبارات وتسجيل النتائج" actions={can(user, "students_edit") ? <ExcelBar ids={["exams"]} /> : undefined} />
      <Flash msg={sp.ok} />
      <div className="grid gap-6 lg:grid-cols-3">
        <form action={createExam} className="card card-pad space-y-3 self-start">
          <h2 className="font-bold text-brand-900">جدولة اختبار</h2>
          <Field label="الطالب *"><select name="student_id" required className="input"><option value="">— اختر —</option>{students.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></Field>
          <Field label="نوع الاختبار"><input name="title" defaultValue="اختبار سبر" className="input" /></Field>
          <Field label="الجزء / المادة"><input name="part" className="input" placeholder="الأجزاء 1-5" /></Field>
          <Field label="المختبِر"><input name="examiner" list="examiners" defaultValue={s.director} className="input" /><datalist id="examiners">{[s.director, ...teachers.map((t) => t.name)].map((n) => <option key={n} value={n} />)}</datalist></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="التاريخ *"><input name="date" type="date" required defaultValue={today()} className="input" /></Field>
            <Field label="الوقت"><input name="time" type="time" className="input" /></Field>
          </div>
          <Field label="ملاحظات"><input name="notes" className="input" /></Field>
          <SubmitButton>جدولة</SubmitButton>
        </form>

        <div className="space-y-6 lg:col-span-2">
          <Section title={`اختبارات قادمة (${upcoming.length})`}>
            {upcoming.length === 0 ? <Empty>لا توجد اختبارات مجدولة</Empty> : (
              <ul className="divide-y divide-stone-100">{upcoming.map((e) => {
                const wa = waLink(e.phone, `السلام عليكم، نذكّركم بموعد ${e.title}${e.part ? ` (${e.part})` : ""} للطالب/ة ${e.student} بتاريخ ${dateLabel(e.date)}${e.time ? ` الساعة ${e.time}` : ""}. وفقكم الله — ${s.academy_name}`);
                return (
                  <li key={e.id} className="p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <Link href={`/students/view?id=${e.student_id}`} className="link">{e.student}</Link>
                        <p className="text-xs text-stone-500">{e.title}{e.part ? ` · ${e.part}` : ""}{e.examiner ? ` · المختبر: ${e.examiner}` : ""}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <StatusBadge map={EXAM_STATUS} value={e.status} />
                        <span className="text-sm font-semibold">{dateLabel(e.date)}{e.time ? ` · ${e.time}` : ""}</span>
                        {wa && <a href={wa} target="_blank" className="btn-ghost btn-sm text-emerald-700" title="تذكير">{I.whatsapp}</a>}
                      </div>
                    </div>
                    <form action={recordResult.bind(null, e.id)} className="mt-3 flex flex-wrap items-end gap-2 rounded-xl bg-paper p-3">
                      <select name="status" defaultValue="passed" className="input w-auto py-1.5 text-xs">{Object.entries(EXAM_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select>
                      <select name="grade" className="input w-auto py-1.5 text-xs"><option value="">التقدير</option>{RATINGS.map((r) => <option key={r}>{r}</option>)}</select>
                      <input name="score" type="number" min={0} max={100} step="0.5" placeholder="الدرجة %" className="input w-24 py-1.5 text-xs" />
                      <input name="notes" placeholder="ملاحظة" className="input w-40 flex-1 py-1.5 text-xs" />
                      <SubmitButton className="btn-primary btn-sm">حفظ النتيجة</SubmitButton>
                    </form>
                  </li>);
              })}</ul>
            )}
          </Section>
          <Section title="النتائج">
            {done.length === 0 ? <Empty>لا توجد نتائج بعد</Empty> : (
              <TableWrap><table className="table">
                <thead><tr><th>التاريخ</th><th>الطالب</th><th>الاختبار</th><th>النتيجة</th><th>التقدير</th><th></th></tr></thead>
                <tbody>{done.map((e) => (
                  <tr key={e.id}>
                    <td className="whitespace-nowrap">{dateLabel(e.date)}</td>
                    <td><Link href={`/students/view?id=${e.student_id}`} className="link">{e.student}</Link></td>
                    <td>{e.title}{e.part ? <span className="text-xs text-stone-500"> · {e.part}</span> : ""}</td>
                    <td><StatusBadge map={EXAM_STATUS} value={e.status} /> {e.score != null && <span className="text-xs tabular-nums">{e.score}%</span>}</td>
                    <td>{e.grade ?? "—"}</td>
                    <td className="text-left whitespace-nowrap">
                      {e.status === "passed" && can(user, "certificates") && <Link href={`/certificates?student=${e.student_id}&grade=${encodeURIComponent(e.grade ?? "")}`} className="btn-ghost btn-sm">إصدار شهادة</Link>}{" "}
                      <form action={deleteExam.bind(null, e.id)} className="inline"><ConfirmButton message="حذف الاختبار؟">✕</ConfirmButton></form>
                    </td>
                  </tr>))}</tbody>
              </table></TableWrap>
            )}
          </Section>
        </div>
      </div>
    </div>
  );
}
