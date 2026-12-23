import { all } from "./db";
import { addDays, today } from "./utils";

export type Alert = { key: string; tone: "red" | "amber" | "blue"; text: string; href: string };

/** Things the manager should not miss: repeated absences, old debts, exams tomorrow, full circles. */
export function alerts(opts: { teacherId: number | null; finance: boolean }): Alert[] {
  const tf = opts.teacherId;
  const tWhere = tf ? "AND (s.teacher_id = ? OR s.circle_id IN (SELECT circle_id FROM circle_teachers WHERE teacher_id = ?))" : "";
  const tArgs = tf ? [tf, tf] : [];
  const out: Alert[] = [];

  // the last 3 reports of the student were all absences
  const absent = all<{ id: number; name: string; n: number }>(
    `SELECT s.id, s.name, COUNT(*) AS n FROM (
        SELECT r.student_id, r.attendance, ROW_NUMBER() OVER (PARTITION BY r.student_id ORDER BY r.date DESC, r.id DESC) AS k
          FROM session_reports r) x
       JOIN students s ON s.id = x.student_id
      WHERE x.k <= 3 AND s.status = 'active' ${tWhere}
      GROUP BY s.id HAVING SUM(x.attendance = 'absent') = 3 ORDER BY s.name`,
    ...tArgs,
  );
  for (const a of absent) out.push({ key: `abs-${a.id}`, tone: "red", text: `${a.name}: غاب آخر 3 حصص متتالية`, href: `/students/view?id=${a.id}` });

  // active students with no report for two weeks
  const silent = all<{ id: number; name: string; last: string | null }>(
    `SELECT s.id, s.name, (SELECT MAX(date) FROM session_reports r WHERE r.student_id = s.id) AS last
       FROM students s WHERE s.status = 'active' ${tWhere}
        AND COALESCE((SELECT MAX(date) FROM session_reports r WHERE r.student_id = s.id), s.join_date, '0000') < ?
      ORDER BY last LIMIT 8`,
    ...tArgs, addDays(today(), -14),
  );
  if (silent.length) out.push({ key: "silent", tone: "amber", text: `لا تقارير منذ أسبوعين: ${silent.map((x) => x.name).join("، ")}`, href: "/reports?new=1" });

  if (opts.finance) {
    const debt = all<{ id: number; name: string; n: number; oldest: string }>(
      `SELECT s.id, s.name, COUNT(*) AS n, MIN(i.due_date) AS oldest FROM invoices i JOIN students s ON s.id = i.student_id
        WHERE i.status IN ('unpaid','partial') AND i.due_date < date('now','localtime')
        GROUP BY s.id HAVING n >= 2 OR MIN(i.due_date) < ? ORDER BY oldest LIMIT 10`,
      addDays(today(), -60),
    );
    for (const d of debt) out.push({ key: `debt-${d.id}`, tone: "red", text: `${d.name}: ${d.n} ${d.n > 1 ? "فواتير متأخرة" : "فاتورة متأخرة"} منذ أكثر من شهرين`, href: `/students/view?id=${d.id}` });
  }

  const exams = all<{ id: number; sid: number; name: string; title: string; date: string; time: string | null }>(
    `SELECT e.id, s.id AS sid, s.name, e.title, e.date, e.time FROM exams e JOIN students s ON s.id = e.student_id
      WHERE e.status = 'scheduled' AND e.date IN (?, ?) ${tWhere} ORDER BY e.date, e.time`,
    today(), addDays(today(), 1), ...tArgs,
  );
  for (const e of exams) out.push({ key: `exam-${e.id}`, tone: "blue", text: `اختبار ${e.date === today() ? "اليوم" : "غداً"}${e.time ? ` ${e.time}` : ""}: ${e.name} — ${e.title}`, href: `/students/view?id=${e.sid}` });

  if (!tf) {
    const full = all<{ id: number; name: string; n: number; capacity: number }>(
      `SELECT c.id, c.name, c.capacity, (SELECT COUNT(*) FROM students s WHERE s.circle_id = c.id AND s.status = 'active') AS n
         FROM circles c WHERE c.status = 'active' AND c.capacity > 0 AND n > c.capacity`,
    );
    for (const c of full) out.push({ key: `full-${c.id}`, tone: "amber", text: `الحلقة «${c.name}» فيها ${c.n} طالباً والسعة ${c.capacity}`, href: `/circles/view?id=${c.id}` });
  }
  return out;
}
