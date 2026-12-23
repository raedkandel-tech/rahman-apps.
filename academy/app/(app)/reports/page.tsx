"use client";
import { useSP } from "@/lib/page";
import Link from "next/link";
import { all } from "@/lib/db";
import { can, requireUser } from "@/lib/auth";
import { addDays, ATTENDANCE, dateLabel, RATINGS, today } from "@/lib/utils";
import { Empty, Field, Flash, PageHeader, StatusBadge, TableWrap } from "@/components/ui";
import { AutoSubmitSelect, ConfirmButton, SubmitButton } from "@/components/client";
import { I } from "@/components/icons";
import { ExcelBar } from "@/components/ExcelTools";
import { createReport, deleteReport } from "./actions";
import { RangePicker } from "@/components/RangePicker";
import { circleComparison } from "@/lib/progress";

export default function Reports() {
  const searchParams = useSP() as Record<string, string | undefined>;
  const user = requireUser("reports");
  const sp = searchParams;
  const isTeacher = user.role === "teacher";
  const from = sp.from ?? addDays(today(), -30);
  const to = sp.to ?? today();
  const where = ["r.date BETWEEN ? AND ?"];
  const params: (string | number)[] = [from, to];
  if (isTeacher) { where.push("r.teacher_id = ?"); params.push(user.teacher_id ?? -1); }
  else if (sp.teacher) { where.push("r.teacher_id = ?"); params.push(Number(sp.teacher)); }
  if (sp.student) { where.push("r.student_id = ?"); params.push(Number(sp.student)); }
  if (sp.attendance) { where.push("r.attendance = ?"); params.push(sp.attendance); }
  const rows = all<{ id: number; date: string; attendance: string; lesson: string | null; memorization: string | null; revision: string | null; mem_ayat: number | null; rev_ayat: number | null; rating: string | null; homework: string | null; notes: string | null; student: string; student_id: number; teacher: string | null }>(
    `SELECT r.*, s.name AS student, t.name AS teacher FROM session_reports r JOIN students s ON s.id = r.student_id LEFT JOIN teachers t ON t.id = r.teacher_id
      WHERE ${where.join(" AND ")} ORDER BY r.date DESC, r.id DESC LIMIT 500`, ...params);
  const students = all<{ id: number; name: string }>(
    `SELECT id, name FROM students WHERE status IN ('active','trial') ${isTeacher ? "AND (teacher_id = ? OR circle_id IN (SELECT circle_id FROM circle_teachers WHERE teacher_id = ?))" : ""} ORDER BY name`, ...(isTeacher ? [user.teacher_id ?? -1, user.teacher_id ?? -1] : []));
  const teachers = isTeacher ? [] : all<{ id: number; name: string }>("SELECT id, name FROM teachers WHERE status='active' ORDER BY name");
  const counts = rows.reduce<Record<string, number>>((a, r) => ((a[r.attendance] = (a[r.attendance] ?? 0) + 1), a), {});
  const showForm = sp.new === "1";
  const circles = circleComparison(from, to, isTeacher ? user.teacher_id ?? -1 : null);
  const memTotal = rows.reduce((a, r) => a + (r.mem_ayat ?? 0), 0);

  return (
    <div>
      <PageHeader title="تقارير الحصص اليومية" subtitle="الحضور والدرس والتقييم لكل حصة — وتُحتسب منها رواتب المعلمين"
        actions={<>{can(user, "students_edit") && <ExcelBar ids={["reports"]} />}{!showForm && <Link href="/reports?new=1" className="btn-primary">{I.plus} تقرير جديد</Link>}</>} />
      <Flash msg={sp.ok} />
      {isTeacher && !user.teacher_id && <p className="mb-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-800">حسابك غير مربوط بملف معلم. اطلب من المدير ربطه من صفحة المستخدمين.</p>}

      {showForm && (
        <form action={createReport} className="card card-pad mb-6">
          <div className="mb-4 flex items-center justify-between"><h2 className="font-bold text-brand-900">تقرير الحصة</h2><Link href="/reports" className="text-sm text-stone-500 hover:underline">إغلاق ✕</Link></div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="الطالب *" className="lg:col-span-2"><select name="student_id" required defaultValue={sp.student ?? ""} className="input"><option value="">— اختر —</option>{students.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>
            <Field label="التاريخ"><input name="date" type="date" defaultValue={today()} className="input" /></Field>
            <Field label="الحضور *"><select name="attendance" className="input">{Object.entries(ATTENDANCE).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select></Field>
            {!isTeacher && <Field label="المعلم (يُؤخذ من ملف الطالب إن تُرك)" className="lg:col-span-2"><select name="teacher_id" className="input"><option value="">— تلقائي —</option>{teachers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></Field>}
            <Field label="الدرس المُدرَّس" className="lg:col-span-2"><input name="lesson" className="input" placeholder="سورة البقرة — الآيات 1-10" /></Field>
            <div className="sm:col-span-2"><RangePicker prefix="mem" label="الحفظ الجديد" /></div>
            <div className="sm:col-span-2"><RangePicker prefix="rev" label="المراجعة" /></div>
            <Field label="ملاحظة على الحفظ (اختياري)"><input name="memorization" className="input" placeholder="تُكتب تلقائياً من السورة والآيات" /></Field>
            <Field label="ملاحظة على المراجعة (اختياري)"><input name="revision" className="input" placeholder="مثال: الجزء 30 كاملاً" /></Field>
            <Field label="التقييم"><select name="rating" className="input"><option value="">—</option>{RATINGS.map((r) => <option key={r}>{r}</option>)}</select></Field>
            <Field label="الواجب للحصة القادمة"><input name="homework" className="input" /></Field>
            <Field label="تحديث التقدم الحالي للطالب" className="lg:col-span-2"><input name="progress" className="input" placeholder="اختياري — مثال: الجزء 26" /></Field>
            <Field label="ملاحظات" className="sm:col-span-2 lg:col-span-4"><textarea name="notes" rows={2} className="input" /></Field>
          </div>
          <div className="mt-5"><SubmitButton>حفظ التقرير</SubmitButton></div>
        </form>
      )}

      <form className="card mb-4 flex flex-wrap items-end gap-3 p-4">
        <div><label className="label">من</label><input name="from" type="date" defaultValue={from} className="input" /></div>
        <div><label className="label">إلى</label><input name="to" type="date" defaultValue={to} className="input" /></div>
        {!isTeacher && <div><label className="label">المعلم</label><AutoSubmitSelect name="teacher" defaultValue={sp.teacher ?? ""} className="input"><option value="">الكل</option>{teachers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</AutoSubmitSelect></div>}
        <div><label className="label">الطالب</label><AutoSubmitSelect name="student" defaultValue={sp.student ?? ""} className="input"><option value="">الكل</option>{students.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</AutoSubmitSelect></div>
        <div><label className="label">الحضور</label><AutoSubmitSelect name="attendance" defaultValue={sp.attendance ?? ""} className="input"><option value="">الكل</option>{Object.entries(ATTENDANCE).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</AutoSubmitSelect></div>
        <button className="btn-primary">عرض</button>
        <div className="mr-auto flex flex-wrap gap-2">{Object.entries(counts).map(([k, n]) => <span key={k} className="text-xs"><StatusBadge map={ATTENDANCE} value={k} /> <b>{n}</b></span>)}</div>
      </form>

      {circles.length > 0 && (
        <div className="card mb-4 overflow-hidden" data-testid="circle-compare">
          <div className="flex items-center justify-between px-5 py-3"><h2 className="font-bold text-brand-900">مقارنة الحلقات في هذه الفترة</h2><span className="text-sm text-stone-500">مجموع الحفظ: <b className="text-brand-700">{memTotal}</b> آية</span></div>
          <TableWrap><table className="table">
            <thead><tr><th>الحلقة</th><th>الطلاب</th><th>الحصص</th><th>نسبة الحضور</th><th>آيات الحفظ</th><th>آيات المراجعة</th><th>متوسط الحفظ للطالب</th></tr></thead>
            <tbody>{circles.map((c) => {
              const rate = c.present + c.absent ? Math.round((c.present / (c.present + c.absent)) * 100) : null;
              return (
                <tr key={c.id ?? 0}>
                  <td className="font-semibold">{c.id ? <Link href={`/circles/view?id=${c.id}`} className="link">{c.name}</Link> : c.name}</td>
                  <td className="tabular-nums">{c.students}</td><td className="tabular-nums">{c.sessions}</td>
                  <td className={`tabular-nums ${rate != null && rate < 70 ? "text-red-600" : ""}`}>{rate == null ? "—" : `${rate}%`}</td>
                  <td className="tabular-nums font-bold text-brand-700">{c.mem}</td><td className="tabular-nums">{c.rev}</td>
                  <td className="tabular-nums">{c.students ? Math.round(c.mem / c.students) : 0}</td>
                </tr>);
            })}</tbody>
          </table></TableWrap>
        </div>
      )}

      <div className="card overflow-hidden">
        {rows.length === 0 ? <Empty>لا توجد تقارير في هذه الفترة</Empty> : (
          <TableWrap><table className="table">
            <thead><tr><th>التاريخ</th><th>الطالب</th>{!isTeacher && <th>المعلم</th>}<th>الحضور</th><th>الدرس</th><th>الحفظ / المراجعة</th><th>التقييم</th><th>ملاحظات</th><th></th></tr></thead>
            <tbody>{rows.map((r) => (
              <tr key={r.id}>
                <td className="whitespace-nowrap">{dateLabel(r.date)}</td>
                <td><Link href={`/students/view?id=${r.student_id}`} className="link">{r.student}</Link></td>
                {!isTeacher && <td>{r.teacher ?? "—"}</td>}
                <td><StatusBadge map={ATTENDANCE} value={r.attendance} /></td>
                <td>{r.lesson ?? "—"}</td>
                <td className="text-xs">{r.memorization ? <span>{r.memorization}{r.mem_ayat ? <b className="text-brand-700"> ({r.mem_ayat} آية)</b> : null}</span> : null}{r.memorization && r.revision ? " / " : ""}{r.revision ? <span className="text-stone-500">{r.revision}{r.rev_ayat ? ` (${r.rev_ayat})` : ""}</span> : null}{!r.memorization && !r.revision ? "—" : null}</td>
                <td>{r.rating ?? "—"}</td>
                <td className="max-w-48 truncate text-xs text-stone-500" title={r.notes ?? ""}>{r.notes ?? ""}{r.homework ? ` · واجب: ${r.homework}` : ""}</td>
                <td className="text-left"><form action={deleteReport.bind(null, r.id)}><ConfirmButton message="حذف التقرير؟">✕</ConfirmButton></form></td>
              </tr>))}</tbody>
          </table></TableWrap>
        )}
      </div>
    </div>
  );
}
