"use client";
import { useSP, usePageParams } from "@/lib/page";
import Link from "next/link";
import { notFound } from "@/lib/nav";
import { all, get, getSettings } from "@/lib/db";
import { can, requireUser } from "@/lib/auth";
import { INVOICE_SELECT, type InvoiceRow } from "@/lib/finance";
import { ATTENDANCE, dateLabel, EXAM_STATUS, INVOICE_STATUS, moneyC, moneyMulti, sumByCur, monthLabel, STUDENT_STATUS, waLink } from "@/lib/utils";
import { Badge, Empty, Flash, PageHeader, Section, StatusBadge, TableWrap } from "@/components/ui";
import { ConfirmButton } from "@/components/client";
import { I } from "@/components/icons";
import { deleteStudent } from "../actions";
import { studentProgress } from "@/lib/progress";
import { ProgressCard } from "@/components/Progress";
import { ShareCard } from "@/components/ShareCard";
import { RafiqCard } from "@/components/RafiqCard";
import { studentTz, timeAt, tzLabel } from "@/lib/tz";

type S = {
  id: number; name: string; gender: string; phone: string | null; guardian_name: string | null; country: string | null; birth_year: number | null;
  status: string; monthly_fee: number; discount: number; join_date: string | null; progress: string | null; notes: string | null;
  program: string | null; plan: string | null; teacher: string | null; teacher_id: number | null; circle: string | null; circle_id: number | null;
  currency: string; timezone: string | null; cloud_id: string | null; circle_time: string | null; circle_days: string | null;
};

export default function StudentPage() {
  const searchParams = useSP() as { ok?: string };
  const params = usePageParams();
  const user = requireUser("students");
  const id = Number((params).id);
  const sp = searchParams;
  const s = get<S>(
    `SELECT s.*, p.name AS program, pl.name AS plan, t.name AS teacher, c.name AS circle, c.time AS circle_time, c.days AS circle_days FROM students s LEFT JOIN circles c ON c.id = s.circle_id
       LEFT JOIN programs p ON p.id = s.program_id LEFT JOIN plans pl ON pl.id = s.plan_id LEFT JOIN teachers t ON t.id = s.teacher_id
      WHERE s.id = ?`, id);
  if (!s) notFound();
  if (user.role === "teacher" && s.teacher_id !== user.teacher_id && !get("SELECT 1 FROM circle_teachers WHERE circle_id = ? AND teacher_id = ?", s.circle_id ?? -1, user.teacher_id ?? -1)) notFound();
  const fin = can(user, "finance");
  const invoices = fin ? all<InvoiceRow>(`${INVOICE_SELECT} WHERE i.student_id = ? ORDER BY i.period DESC`, id) : [];
  const payments = fin ? all<{ id: number; receipt_no: string; amount: number; currency: string; method: string; date: string; invoice_number: string | null }>(
    `SELECT p.id, p.receipt_no, p.amount, p.currency, p.method, p.date, i.number AS invoice_number FROM payments p LEFT JOIN invoices i ON i.id = p.invoice_id WHERE p.student_id = ? ORDER BY p.date DESC`, id) : [];
  const reports = all<{ id: number; date: string; attendance: string; lesson: string | null; memorization: string | null; rating: string | null; notes: string | null; teacher: string | null }>(
    `SELECT r.*, t.name AS teacher FROM session_reports r LEFT JOIN teachers t ON t.id = r.teacher_id WHERE r.student_id = ? ORDER BY r.date DESC LIMIT 30`, id);
  const exams = all<{ id: number; title: string; date: string; status: string; grade: string | null; score: number | null }>("SELECT * FROM exams WHERE student_id = ? ORDER BY date DESC", id);
  const certs = all<{ id: number; number: string; type: string; issue_date: string }>("SELECT * FROM certificates WHERE student_id = ? ORDER BY issue_date DESC", id);
  const att = get<{ present: number; total: number }>(
    "SELECT SUM(attendance='present') AS present, SUM(attendance IN ('present','absent','excused')) AS total FROM session_reports WHERE student_id = ?", id)!;
  const attRate = att.total ? Math.round(((att.present ?? 0) / att.total) * 100) : null;
  const balanceT = sumByCur(invoices.filter((i) => i.status === "unpaid" || i.status === "partial"), (i) => i.balance, (i) => i.currency);
  const balance = balanceT.USD + balanceT.SYP;
  const totalPaid = sumByCur(payments, (p) => p.amount, (p) => p.currency);
  const wa = waLink(s.phone);
  const stz = studentTz(s);
  const tzNote = timeAt(s.circle_time, getSettings().timezone || "Asia/Damascus", stz);
  const prog = studentProgress(id);

  const info: [string, React.ReactNode][] = [
    ["الهاتف / واتساب", s.phone ? <span dir="ltr">{s.phone}</span> : "—"],
    ["ولي الأمر", s.guardian_name ?? "—"],
    ["الدولة", s.country ?? "—"],
    ["سنة الميلاد", s.birth_year ?? "—"],
    ["البرنامج", s.program ?? "—"],
    ["الحلقة", s.circle ?? "—"],
    ...(s.circle_time || s.circle_days ? [["موعد الحلقة", <span key="t">{[s.circle_days, s.circle_time].filter(Boolean).join(" — ")}{tzNote ? <span className="block text-xs text-sky-700" data-testid="local-time">{tzNote}</span> : null}</span>] as [string, React.ReactNode]] : []),
    ...(stz ? [["المنطقة الزمنية", tzLabel(stz)] as [string, React.ReactNode]] : []),
    ["المعلم/ة", s.teacher ?? "—"],
    ["الباقة", s.plan ?? "مخصصة"],
    ["تاريخ الالتحاق", dateLabel(s.join_date)],
    ["التقدم الحالي", s.progress ?? "—"],
  ];
  if (fin) info.push(["الرسوم الشهرية", `${moneyC(s.monthly_fee, s.currency)}${s.discount ? ` − خصم ${moneyC(s.discount, s.currency)}` : ""}`]);

  return (
    <div>
      <PageHeader
        title={s.name}
        subtitle={<span className="flex items-center gap-2"><StatusBadge map={STUDENT_STATUS} value={s.status} /> {s.program ?? ""}</span>}
        actions={
          <>
            {wa && <a href={wa} target="_blank" className="btn-ghost text-emerald-700">{I.whatsapp} واتساب</a>}
            {fin && <Link href={`/payments?new=1&student=${s.id}`} className="btn-gold">تسجيل دفعة</Link>}
            {can(user, "reports") && <Link href={`/reports?new=1&student=${s.id}`} className="btn-ghost">تقرير حصة</Link>}
            {can(user, "students_edit") && <Link href={`/students/edit?id=${s.id}`} className="btn-primary">تعديل</Link>}
          </>
        }
      />
      <Flash msg={sp.ok} />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6">
          <section className="card card-pad">
            <dl className="space-y-3 text-sm">
              {info.map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4 border-b border-stone-100 pb-2 last:border-0 last:pb-0">
                  <dt className="text-stone-500">{k}</dt><dd className="text-left font-medium">{v}</dd>
                </div>
              ))}
            </dl>
            {s.notes && <p className="mt-4 rounded-xl bg-paper p-3 text-sm text-stone-600">{s.notes}</p>}
          </section>
          <div className="grid grid-cols-2 gap-3">
            <div className="card p-4 text-center"><p className="text-xs text-stone-500">نسبة الحضور</p><p className="mt-1 text-2xl font-bold text-brand-700">{attRate === null ? "—" : `${attRate}%`}</p></div>
            {fin ? (
              <div className="card p-4 text-center"><p className="text-xs text-stone-500">المستحق عليه</p><p className={`mt-1 text-2xl font-bold ${balance > 0 ? "text-red-600" : "text-brand-700"}`}>{moneyMulti(balanceT)}</p></div>
            ) : (
              <div className="card p-4 text-center"><p className="text-xs text-stone-500">الحصص المسجلة</p><p className="mt-1 text-2xl font-bold text-brand-700">{att.total ?? 0}</p></div>
            )}
          </div>
          {can(user, "students_edit") && <ShareCard kind="parent" refId={s.id} name={s.name} phone={s.phone} />}
          {can(user, "students_edit") && <RafiqCard kind="student" refId={s.id} name={s.name} cloudId={s.cloud_id} phone={s.phone} gender={s.gender} />}
          {can(user, "students_edit") && (
            <form action={deleteStudent.bind(null, s.id)}>
              <ConfirmButton message="سيتم حذف الطالب مع فواتيره ودفعاته وتقاريره نهائياً. هل أنت متأكد؟">حذف الطالب</ConfirmButton>
            </form>
          )}
        </div>

        <div className="space-y-6 lg:col-span-2">
          {fin && (
            <Section title="الفواتير" actions={<span className="text-xs text-stone-500">إجمالي المدفوع: <b className="text-brand-700">{moneyMulti(totalPaid)}</b></span>}>
              {invoices.length === 0 ? <Empty>لا توجد فواتير</Empty> : (
                <TableWrap><table className="table">
                  <thead><tr><th>رقم</th><th>الشهر</th><th>الصافي</th><th>المدفوع</th><th>الحالة</th><th></th></tr></thead>
                  <tbody>{invoices.map((i) => (
                    <tr key={i.id}>
                      <td><Link href={`/invoices/view?id=${i.id}`} className="link" dir="ltr">{i.number}</Link></td>
                      <td>{monthLabel(i.period)}</td>
                      <td className="tabular-nums">{moneyC(i.net, i.currency)}</td>
                      <td className="tabular-nums">{moneyC(i.paid, i.currency)}</td>
                      <td>{i.overdue ? <Badge tone="red">متأخرة</Badge> : <StatusBadge map={INVOICE_STATUS} value={i.status} />}</td>
                      <td className="text-left">{(i.status === "unpaid" || i.status === "partial") && <Link href={`/payments?new=1&invoice=${i.id}`} className="btn-ghost btn-sm">تسديد</Link>}</td>
                    </tr>))}</tbody>
                </table></TableWrap>
              )}
            </Section>
          )}

          <Section title="التقدم في الحفظ" actions={<Link href={`/students/report?id=${s.id}`} className="btn-ghost btn-sm" data-testid="monthly-report">التقرير الشهري (PDF)</Link>}>
            <ProgressCard p={prog} />
          </Section>

          <Section title="سجل الحصص (آخر 30)">
            {reports.length === 0 ? <Empty>لا توجد تقارير</Empty> : (
              <TableWrap><table className="table">
                <thead><tr><th>التاريخ</th><th>الحضور</th><th>الدرس</th><th>الحفظ</th><th>التقييم</th><th>المعلم</th></tr></thead>
                <tbody>{reports.map((r) => (
                  <tr key={r.id}>
                    <td className="whitespace-nowrap">{dateLabel(r.date)}</td>
                    <td><StatusBadge map={ATTENDANCE} value={r.attendance} /></td>
                    <td>{r.lesson ?? "—"}</td><td>{r.memorization ?? "—"}</td><td>{r.rating ?? "—"}</td><td>{r.teacher ?? "—"}</td>
                  </tr>))}</tbody>
              </table></TableWrap>
            )}
          </Section>

          <div className="grid gap-6 md:grid-cols-2">
            <Section title="الاختبارات">
              {exams.length === 0 ? <Empty>لا توجد اختبارات</Empty> : (
                <ul className="divide-y divide-stone-100">{exams.map((e) => (
                  <li key={e.id} className="flex items-center justify-between gap-2 px-5 py-3 text-sm">
                    <div><p className="font-semibold">{e.title}</p><p className="text-xs text-stone-500">{dateLabel(e.date)}{e.grade ? ` · ${e.grade}` : ""}{e.score != null ? ` · ${e.score}%` : ""}</p></div>
                    <StatusBadge map={EXAM_STATUS} value={e.status} />
                  </li>))}</ul>
              )}
            </Section>
            <Section title="الشهادات">
              {certs.length === 0 ? <Empty>لا توجد شهادات</Empty> : (
                <ul className="divide-y divide-stone-100">{certs.map((c) => (
                  <li key={c.id} className="flex items-center justify-between gap-2 px-5 py-3 text-sm">
                    <div><p className="font-semibold">{c.type}</p><p className="text-xs text-stone-500">{dateLabel(c.issue_date)}</p></div>
                    <Link href={`/certificates/view?id=${c.id}`} className="btn-ghost btn-sm">عرض</Link>
                  </li>))}</ul>
              )}
            </Section>
          </div>
        </div>
      </div>
    </div>
  );
}
