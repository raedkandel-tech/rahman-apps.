import { all, get, getSettings } from "./db";
import { INVOICE_SELECT, type InvoiceRow } from "./finance";
import { rangeLabel } from "./suras";
import { studentTz, timeAt } from "./tz";
import { moneyC, today } from "./utils";

/** Everything a parent should see about one month. Plain data: also sent (encrypted) to the parents' link. */
export type MonthReport = {
  academy: { name: string; slogan: string; phone: string; email: string };
  student: { name: string; program: string | null; circle: string | null; teacher: string | null; schedule: string | null; localTime: string | null; progress: string | null };
  month: string;
  att: { present: number; absent: number; excused: number; teacher_absent: number; rate: number | null };
  mem: { ayat: number; rev: number; total: number };
  sessions: { date: string; attendance: string; mem: string | null; rev: string | null; rating: string | null; homework: string | null; notes: string | null }[];
  ratings: { rating: string; n: number }[];
  exams: { title: string; date: string; status: string; grade: string | null; score: number | null }[];
  fees: { period: string; amount: string; balance: string; status: string }[] | null;
  made: string;
};

export function monthlyReport(studentId: number, month: string, withFees: boolean): MonthReport | null {
  const s = get<{ name: string; program: string | null; circle: string | null; teacher: string | null; time: string | null; days: string | null; progress: string | null; country: string | null; timezone: string | null }>(
    `SELECT s.name, s.progress, s.country, s.timezone, p.name AS program, c.name AS circle, c.time, c.days, t.name AS teacher
       FROM students s LEFT JOIN programs p ON p.id = s.program_id LEFT JOIN circles c ON c.id = s.circle_id LEFT JOIN teachers t ON t.id = s.teacher_id
      WHERE s.id = ?`, studentId);
  if (!s) return null;
  const st = getSettings();
  const rows = all<{ date: string; attendance: string; memorization: string | null; revision: string | null; mem_sura: number | null; mem_from: number | null; mem_to: number | null; mem_ayat: number | null;
    rev_sura: number | null; rev_from: number | null; rev_to: number | null; rev_ayat: number | null; rating: string | null; homework: string | null; notes: string | null }>(
    "SELECT * FROM session_reports WHERE student_id = ? AND substr(date,1,7) = ? ORDER BY date, id", studentId, month);
  const count = (a: string) => rows.filter((r) => r.attendance === a).length;
  const present = count("present"), absent = count("absent"), excused = count("excused");
  const ratings = [...new Set(rows.map((r) => r.rating).filter(Boolean))].map((rating) => ({ rating: rating!, n: rows.filter((r) => r.rating === rating).length }));
  const total = get<{ v: number }>("SELECT COALESCE(SUM(mem_ayat),0) AS v FROM session_reports WHERE student_id = ? AND date <= ?", studentId, `${month}-31`)!.v;
  const fees = withFees
    ? all<InvoiceRow>(`${INVOICE_SELECT} WHERE i.student_id = ? AND i.status != 'cancelled' AND (i.period = ? OR i.status IN ('unpaid','partial')) ORDER BY i.period`, studentId, month)
        .map((i) => ({ period: i.period, amount: moneyC(i.net, i.currency), balance: moneyC(i.balance, i.currency), status: i.status }))
    : null;
  return {
    academy: { name: st.academy_name, slogan: st.academy_slogan, phone: st.phone, email: st.email },
    student: {
      name: s.name, program: s.program, circle: s.circle, teacher: s.teacher, progress: s.progress,
      schedule: [s.days, s.time].filter(Boolean).join(" — ") || null,
      localTime: timeAt(s.time, st.timezone || "Asia/Damascus", studentTz(s)),
    },
    month,
    att: { present, absent, excused, teacher_absent: count("teacher_absent"), rate: present + absent ? Math.round((present / (present + absent)) * 100) : null },
    mem: { ayat: rows.reduce((a, r) => a + (r.mem_ayat ?? 0), 0), rev: rows.reduce((a, r) => a + (r.rev_ayat ?? 0), 0), total },
    sessions: rows.map((r) => ({
      date: r.date, attendance: r.attendance, rating: r.rating, homework: r.homework, notes: r.notes,
      mem: r.mem_sura ? `${rangeLabel(r.mem_sura, r.mem_from, r.mem_to)}${r.mem_ayat ? ` (${r.mem_ayat} آية)` : ""}` : r.memorization,
      rev: r.rev_sura ? `${rangeLabel(r.rev_sura, r.rev_from, r.rev_to)}${r.rev_ayat ? ` (${r.rev_ayat} آية)` : ""}` : r.revision,
    })),
    ratings,
    exams: all<{ title: string; date: string; status: string; grade: string | null; score: number | null }>(
      "SELECT title, date, status, grade, score FROM exams WHERE student_id = ? AND substr(date,1,7) = ? ORDER BY date", studentId, month),
    fees,
    made: today(),
  };
}

/** Short WhatsApp text of the report. */
export function reportText(r: MonthReport, monthName: string): string {
  const lines = [
    `السلام عليكم ورحمة الله، تقرير ${monthName} للطالب/ة ${r.student.name}:`,
    `• الحضور: ${r.att.present} حصة${r.att.absent ? ` · غياب ${r.att.absent}` : ""}${r.att.excused ? ` · بعذر ${r.att.excused}` : ""}${r.att.rate != null ? ` (${r.att.rate}%)` : ""}`,
    `• الحفظ الجديد: ${r.mem.ayat} آية · المراجعة: ${r.mem.rev} آية`,
    r.student.progress ? `• التقدم: ${r.student.progress}` : "",
    r.ratings.length ? `• التقييم: ${r.ratings.map((x) => `${x.rating} (${x.n})`).join("، ")}` : "",
    `— ${r.academy.name}`,
  ];
  return lines.filter(Boolean).join("\n");
}
