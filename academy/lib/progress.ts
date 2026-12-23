import { all, get } from "./db";
import { rangeAyat, rangeLabel } from "./suras";
import { optInt, optStr, shiftMonth, thisMonth } from "./utils";

/** Reads the sura/ayah fields of the report form. */
export function readRanges(fd: FormData) {
  const r = (p: "mem" | "rev") => {
    const sura = optInt(fd, `${p}_sura`) || null;
    const from = sura ? optInt(fd, `${p}_from`) : null;
    const to = sura && from ? optInt(fd, `${p}_to`) ?? from : null;
    return { sura, from, to: to && from && to < from ? from : to, ayat: rangeAyat(sura, from, to) || null };
  };
  const mem = r("mem"), rev = r("rev");
  return {
    mem, rev,
    memText: optStr(fd, "memorization") ?? (mem.sura ? rangeLabel(mem.sura, mem.from, mem.to) : null),
    revText: optStr(fd, "revision") ?? (rev.sura ? rangeLabel(rev.sura, rev.from, rev.to) : null),
  };
}

export type StudentProgress = {
  total: number; month: number; reviewed: number; sessions: number;
  months: { m: string; mem: number; rev: number }[];
  suras: { sura: number; ayat: number; last: string }[];
};

/** Memorized ayat (counted from the structured reports), per month and per sura. */
export function studentProgress(studentId: number, monthsBack = 6): StudentProgress {
  const t = get<{ total: number; reviewed: number; sessions: number }>(
    "SELECT COALESCE(SUM(mem_ayat),0) AS total, COALESCE(SUM(rev_ayat),0) AS reviewed, COUNT(*) AS sessions FROM session_reports WHERE student_id = ? AND attendance = 'present'", studentId)!;
  const now = thisMonth();
  const months = Array.from({ length: monthsBack }, (_, i) => shiftMonth(now, i - monthsBack + 1)).map((m) => {
    const r = get<{ mem: number; rev: number }>(
      "SELECT COALESCE(SUM(mem_ayat),0) AS mem, COALESCE(SUM(rev_ayat),0) AS rev FROM session_reports WHERE student_id = ? AND substr(date,1,7) = ?", studentId, m)!;
    return { m, ...r };
  });
  const suras = all<{ sura: number; ayat: number; last: string }>(
    "SELECT mem_sura AS sura, SUM(mem_ayat) AS ayat, MAX(date) AS last FROM session_reports WHERE student_id = ? AND mem_sura IS NOT NULL GROUP BY mem_sura ORDER BY last DESC",
    studentId);
  return { ...t, month: months[months.length - 1].mem, months, suras };
}

export type CircleRow = { id: number | null; name: string; students: number; sessions: number; present: number; absent: number; mem: number; rev: number };

/** Circles side by side for a period: attendance and ayat memorized / reviewed. */
export function circleComparison(from: string, to: string, teacherId: number | null): CircleRow[] {
  const tf = teacherId ? "AND (s.teacher_id = ? OR s.circle_id IN (SELECT circle_id FROM circle_teachers WHERE teacher_id = ?))" : "";
  return all<CircleRow>(
    `SELECT c.id, COALESCE(c.name, 'بدون حلقة') AS name, COUNT(DISTINCT r.student_id) AS students, COUNT(*) AS sessions,
            SUM(r.attendance = 'present') AS present, SUM(r.attendance = 'absent') AS absent,
            COALESCE(SUM(r.mem_ayat),0) AS mem, COALESCE(SUM(r.rev_ayat),0) AS rev
       FROM session_reports r JOIN students s ON s.id = r.student_id LEFT JOIN circles c ON c.id = s.circle_id
      WHERE r.date BETWEEN ? AND ? ${tf}
      GROUP BY c.id ORDER BY mem DESC, name`,
    from, to, ...(teacherId ? [teacherId, teacherId] : []));
}
