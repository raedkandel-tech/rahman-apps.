"use client";
import BackupReminder from "@/components/BackupReminder";
import { useSP } from "@/lib/page";
import Link from "next/link";
import { all, get, getSettings } from "@/lib/db";
import { can, requireUser } from "@/lib/auth";
import { redirect } from "@/lib/nav";
import { INVOICE_SELECT, monthTotals, outstanding, type InvoiceRow } from "@/lib/finance";
import { ATTENDANCE, curOf, dateLabel, money, moneyC, moneyMulti, monthLabel, shiftMonth, sym, thisMonth, today } from "@/lib/utils";
import { alerts } from "@/lib/alerts";
import { Badge, CurTabs, Empty, Flash, PageHeader, Section, Stat, StatusBadge, TableWrap } from "@/components/ui";
import { I } from "@/components/icons";
import { ExcelHub } from "@/components/ExcelTools";

export default function Dashboard() {
  const searchParams = useSP() as { denied?: string; ok?: string; cur?: string };
  const user = requireUser("dashboard");
  // each role starts where its work is
  if (!searchParams.denied && user.role === "teacher") redirect("/today");
  if (!searchParams.denied && user.role === "accountant") redirect("/finance");
  const sp = searchParams;
  const s = getSettings();
  const C = curOf(searchParams.cur);
  const cur = sym(C);
  const period = thisMonth();
  const isFinance = can(user, "finance");
  const tf = user.role === "teacher" && user.teacher_id ? user.teacher_id : null;

  const studentCounts = get<{ active: number; trial: number; total: number }>(
    `SELECT SUM(status='active') AS active, SUM(status='trial') AS trial, COUNT(*) AS total FROM students ${tf ? "WHERE teacher_id = ?" : ""}`,
    ...(tf ? [tf] : []),
  )!;
  const teacherCount = get<{ c: number }>("SELECT COUNT(*) AS c FROM teachers WHERE status='active'")!.c;
  const sessionsMonth = get<{ c: number }>(
    `SELECT COUNT(*) AS c FROM session_reports WHERE substr(date,1,7) = ? AND attendance='present' ${tf ? "AND teacher_id = ?" : ""}`,
    period,
    ...(tf ? [tf] : []),
  )!.c;

  const totals = monthTotals(period, C);
  const out = outstanding();
  const collectionRate = totals.billed > 0 ? Math.min(100, Math.round((totals.income / totals.billed) * 100)) : 0;

  const months = Array.from({ length: 6 }, (_, i) => shiftMonth(period, i - 5));
  const series = months.map((m) => ({ m, ...monthTotals(m, C) }));
  const maxBar = Math.max(1, ...series.map((x) => Math.max(x.income, x.expenses)));

  const overdue = isFinance
    ? all<InvoiceRow>(`${INVOICE_SELECT} WHERE i.status IN ('unpaid','partial') ORDER BY i.due_date LIMIT 6`)
    : [];
  const exams = all<{ id: number; title: string; date: string; time: string | null; student: string; examiner: string | null }>(
    `SELECT e.id, e.title, e.date, e.time, s.name AS student, e.examiner FROM exams e JOIN students s ON s.id = e.student_id
      WHERE e.status = 'scheduled' AND e.date >= ? ${tf ? "AND s.teacher_id = ?" : ""} ORDER BY e.date, e.time LIMIT 5`,
    today(),
    ...(tf ? [tf] : []),
  );
  const reports = all<{ id: number; date: string; student: string; teacher: string | null; attendance: string; lesson: string | null; rating: string | null }>(
    `SELECT r.id, r.date, s.name AS student, t.name AS teacher, r.attendance, r.lesson, r.rating
       FROM session_reports r JOIN students s ON s.id = r.student_id LEFT JOIN teachers t ON t.id = r.teacher_id
      ${tf ? "WHERE r.teacher_id = ?" : ""} ORDER BY r.date DESC, r.id DESC LIMIT 6`,
    ...(tf ? [tf] : []),
  );
  const byProgram = all<{ name: string; c: number }>(
    `SELECT COALESCE(p.name,'بدون برنامج') AS name, COUNT(*) AS c FROM students s LEFT JOIN programs p ON p.id = s.program_id
      WHERE s.status='active' GROUP BY p.name ORDER BY c DESC`,
  );
  const progMax = Math.max(1, ...byProgram.map((p) => p.c));
  const hour = new Date().getHours();
  const warn = alerts({ teacherId: tf, finance: isFinance });

  return (
    <div>
      <BackupReminder />
      {sp.denied && (
        <div className="mb-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          ليست لديك صلاحية لفتح تلك الصفحة.
        </div>
      )}
      <PageHeader
        title={`${hour < 12 ? "صباح الخير" : "مساء الخير"}، ${user.name}`}
        subtitle={`${s.academy_name} · ملخص ${monthLabel(period)}`}
        actions={
          <>
            {can(user, "students_edit") && (
              <Link href="/students/new" className="btn-primary">{I.plus} طالب جديد</Link>
            )}
            {can(user, "reports") && (
              <Link href="/reports?new=1" className="btn-ghost">تقرير حصة</Link>
            )}
            {isFinance && (
              <Link href="/payments?new=1" className="btn-gold">تسجيل دفعة</Link>
            )}
          </>
        }
      />
      <Flash msg={sp.ok} />

      {warn.length > 0 && (
        <Section title={`تنبيهات (${warn.length})`} className="mb-6">
          <ul className="divide-y divide-stone-100" data-testid="alerts">
            {warn.map((a) => (
              <li key={a.key}>
                <Link href={a.href} className="flex items-center gap-3 px-5 py-3 text-sm hover:bg-stone-50">
                  <i className={`h-2.5 w-2.5 shrink-0 rounded-full ${a.tone === "red" ? "bg-red-500" : a.tone === "amber" ? "bg-amber-400" : "bg-sky-500"}`} />
                  <span>{a.text}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {isFinance && <div className="mb-3 flex justify-end"><CurTabs value={C} href={(c) => `/?cur=${c}`} /></div>}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="الطلاب النشطون" value={studentCounts.active ?? 0} hint={`${studentCounts.trial ?? 0} تجريبي · ${studentCounts.total} إجمالي`} icon={I.students} href="/students" />
        {isFinance ? (
          <>
            <Stat label={`المقبوضات — ${monthLabel(period)}`} value={moneyC(totals.income, C)} hint={`نسبة التحصيل ${collectionRate}% من ${moneyC(totals.billed, C)}`} tone="gold" icon={I.payment} href="/payments" />
            <Stat label="صافي الربح هذا الشهر" value={moneyC(totals.net, C)} hint={`المصروفات ${moneyC(totals.expenses, C)}`} tone={totals.net >= 0 ? "blue" : "red"} icon={I.chart} href="/finance" />
            <Stat label="مستحقات غير محصّلة" value={moneyMulti(out.total)} hint={`${out.count} فاتورة · ${out.overdue} متأخرة`} tone="red" icon={I.alert} href="/invoices?status=open" />
          </>
        ) : (
          <>
            <Stat label="المعلمون" value={teacherCount} tone="gold" icon={I.teachers} />
            <Stat label="حصص هذا الشهر" value={sessionsMonth} tone="blue" icon={I.report} href="/reports" />
            <Stat label="اختبارات قادمة" value={exams.length} tone="red" icon={I.exam} href="/exams" />
          </>
        )}
      </div>

      <div className="mt-6"><ExcelHub /></div>

      {isFinance && (
        <div className="mt-6 grid gap-6 lg:grid-cols-3">
          <Section title="الإيرادات والمصروفات — آخر 6 أشهر" className="lg:col-span-2">
            <div className="px-5 pt-4 pb-5">
              <div className="mb-3 flex gap-4 text-xs text-stone-500">
                <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm bg-brand-600" /> المقبوضات</span>
                <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm bg-gold-400" /> المصروفات</span>
              </div>
              <div className="flex h-52 items-end gap-3 sm:gap-5">
                {series.map((x) => (
                  <div key={x.m} className="flex flex-1 flex-col items-center gap-2">
                    <div className="flex h-44 w-full items-end justify-center gap-1">
                      <div title={`المقبوضات ${moneyC(x.income, C)}`} className="w-1/2 max-w-7 rounded-t-md bg-brand-600" style={{ height: `${(x.income / maxBar) * 100}%`, minHeight: x.income ? 3 : 0 }} />
                      <div title={`المصروفات ${moneyC(x.expenses, C)}`} className="w-1/2 max-w-7 rounded-t-md bg-gold-400" style={{ height: `${(x.expenses / maxBar) * 100}%`, minHeight: x.expenses ? 3 : 0 }} />
                    </div>
                    <span className="text-[11px] whitespace-nowrap text-stone-500">{monthLabel(x.m).replace(/ \d{4}$/, "")}</span>
                  </div>
                ))}
              </div>
            </div>
          </Section>
          <Section title="الطلاب حسب البرنامج">
            <div className="space-y-3 px-5 py-4">
              {byProgram.length === 0 && <Empty>لا يوجد طلاب بعد</Empty>}
              {byProgram.map((p) => (
                <div key={p.name}>
                  <div className="mb-1 flex justify-between text-sm"><span>{p.name}</span><span className="font-semibold tabular-nums">{p.c}</span></div>
                  <div className="h-2 rounded-full bg-stone-100"><div className="h-2 rounded-full bg-brand-500" style={{ width: `${(p.c / progMax) * 100}%` }} /></div>
                </div>
              ))}
            </div>
          </Section>
        </div>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        {isFinance && (
          <Section title="فواتير مستحقة" actions={<Link href="/invoices?status=open" className="link text-xs">عرض الكل</Link>}>
            {overdue.length === 0 ? <Empty>لا توجد مستحقات — الحمد لله</Empty> : (
              <TableWrap>
                <table className="table">
                  <tbody>
                    {overdue.map((i) => (
                      <tr key={i.id}>
                        <td><Link href={`/students/view?id=${i.student_id}`} className="link">{i.student_name}</Link><div className="text-xs text-stone-400">{monthLabel(i.period)}</div></td>
                        <td className="tabular-nums font-semibold">{moneyC(i.balance, i.currency)}</td>
                        <td>{i.overdue ? <Badge tone="red">متأخرة منذ {dateLabel(i.due_date)}</Badge> : <Badge tone="amber">تستحق {dateLabel(i.due_date)}</Badge>}</td>
                        <td className="text-left"><Link href={`/payments?new=1&invoice=${i.id}`} className="btn-ghost btn-sm">تسديد</Link></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableWrap>
            )}
          </Section>
        )}

        <Section title="اختبارات السبر القادمة" actions={<Link href="/exams" className="link text-xs">عرض الكل</Link>}>
          {exams.length === 0 ? <Empty>لا توجد اختبارات مجدولة</Empty> : (
            <ul className="divide-y divide-stone-100">
              {exams.map((e) => (
                <li key={e.id} className="flex items-center justify-between gap-3 px-5 py-3">
                  <div>
                    <p className="font-semibold">{e.student}</p>
                    <p className="text-xs text-stone-500">{e.title}{e.examiner ? ` · المختبر: ${e.examiner}` : ""}</p>
                  </div>
                  <Badge tone="blue">{dateLabel(e.date)}{e.time ? ` · ${e.time}` : ""}</Badge>
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section title="آخر تقارير الحصص" actions={<Link href="/reports" className="link text-xs">عرض الكل</Link>} className={isFinance ? "lg:col-span-2" : ""}>
          {reports.length === 0 ? <Empty>لم تُسجَّل تقارير بعد</Empty> : (
            <TableWrap>
              <table className="table">
                <thead><tr><th>التاريخ</th><th>الطالب</th><th>المعلم</th><th>الحضور</th><th>الدرس</th><th>التقييم</th></tr></thead>
                <tbody>
                  {reports.map((r) => (
                    <tr key={r.id}>
                      <td className="whitespace-nowrap">{dateLabel(r.date)}</td>
                      <td className="font-semibold">{r.student}</td>
                      <td>{r.teacher ?? "—"}</td>
                      <td><StatusBadge map={ATTENDANCE} value={r.attendance} /></td>
                      <td className="max-w-56 truncate">{r.lesson ?? "—"}</td>
                      <td>{r.rating ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableWrap>
          )}
        </Section>
      </div>
    </div>
  );
}
