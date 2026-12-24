import { all } from "./db";
import { addDays, today } from "./utils";

const norm = (s: string) => s.replace(/[إأآ]/g, "ا").replace(/ة/g, "ه");
const DAYS = ["الاحد", "الاثنين", "الثلاثاء", "الاربعاء", "الخميس", "الجمعه", "السبت"];
const SHORT = ["احد", "اثنين", "ثلاثاء", "اربعاء", "خميس", "جمعه", "سبت"];
export const todayName = () => ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"][new Date().getDay()];

/** does a circle meet today? ("السبت والاثنين"، "يومياً"، "كل يوم عدا الجمعة"…) */
export function meetsToday(days: string | null): boolean | null {
  if (!days?.trim()) return null; // not written
  const d = norm(days);
  const i = new Date().getDay();
  const has = (t: string) => t.includes(DAYS[i]) || t.includes(SHORT[i]);
  const parts = d.split(/ما عدا|عدا|باستثناء/);
  if (parts.length > 1) return !has(parts.slice(1).join(" ")); // "كل يوم عدا الجمعة"
  if (/(يومي|كل يوم|كل الايام)/.test(d)) return true;
  return has(d);
}

export type TodayCircle = { id: number; name: string; time: string | null; days: string | null; teachers: string | null; students: number; reported: number; meets: boolean | null };
export function todayCircles(teacherId: number | null): TodayCircle[] {
  const w = teacherId ? "AND c.id IN (SELECT circle_id FROM circle_teachers WHERE teacher_id = ?)" : "";
  const rows = all<Omit<TodayCircle, "meets">>(
    `SELECT c.id, c.name, c.time, c.days,
            (SELECT group_concat(t.name, '، ') FROM circle_teachers ct JOIN teachers t ON t.id = ct.teacher_id WHERE ct.circle_id = c.id) AS teachers,
            (SELECT COUNT(*) FROM students s WHERE s.circle_id = c.id AND s.status IN ('active','trial')) AS students,
            (SELECT COUNT(DISTINCT r.student_id) FROM session_reports r JOIN students s ON s.id = r.student_id WHERE s.circle_id = c.id AND r.date = ?) AS reported
       FROM circles c WHERE c.status = 'active' ${w} ORDER BY c.time, c.name`,
    today(), ...(teacherId ? [teacherId] : []));
  return rows.map((r) => ({ ...r, meets: meetsToday(r.days) }));
}

export type TodayStudent = { id: number; name: string; circle: string | null; reported: number; last_mem: string | null };
/** the teacher's students, with whether today's report is written */
export function myStudentsToday(teacherId: number): TodayStudent[] {
  return all<TodayStudent>(
    `SELECT s.id, s.name, c.name AS circle,
            EXISTS (SELECT 1 FROM session_reports r WHERE r.student_id = s.id AND r.date = ?) AS reported,
            (SELECT r.memorization FROM session_reports r WHERE r.student_id = s.id AND r.memorization IS NOT NULL ORDER BY r.date DESC, r.id DESC LIMIT 1) AS last_mem
       FROM students s LEFT JOIN circles c ON c.id = s.circle_id
      WHERE s.status IN ('active','trial') AND (s.teacher_id = ? OR s.circle_id IN (SELECT circle_id FROM circle_teachers WHERE teacher_id = ?))
      ORDER BY c.time, c.name, s.name`, today(), teacherId, teacherId);
}

export const absentToday = () => all<{ id: number; name: string; phone: string | null; attendance: string; teacher: string | null }>(
  `SELECT s.id, s.name, s.phone, r.attendance, t.name AS teacher FROM session_reports r JOIN students s ON s.id = r.student_id
     LEFT JOIN teachers t ON t.id = r.teacher_id WHERE r.date = ? AND r.attendance IN ('absent','excused') ORDER BY s.name`, today());

export const unpaid = () => all<{ id: number; student_id: number; name: string; phone: string | null; due: number; currency: string; due_date: string }>(
  `SELECT i.id, i.student_id, s.name, s.phone, (i.amount - i.discount - COALESCE((SELECT SUM(p.amount) FROM payments p WHERE p.invoice_id = i.id), 0)) AS due,
          i.currency, i.due_date
     FROM invoices i JOIN students s ON s.id = i.student_id
    WHERE i.status IN ('unpaid','partial') AND i.due_date < ? ORDER BY i.due_date LIMIT 12`, today());

export const examsSoon = (teacherId: number | null) => all<{ id: number; name: string; title: string; date: string; time: string | null }>(
  `SELECT e.id, s.name, e.title, e.date, e.time FROM exams e JOIN students s ON s.id = e.student_id
    WHERE e.status = 'scheduled' AND e.date BETWEEN ? AND ?
    ${teacherId ? "AND (s.teacher_id = ? OR s.circle_id IN (SELECT circle_id FROM circle_teachers WHERE teacher_id = ?))" : ""}
    ORDER BY e.date, e.time LIMIT 12`, today(), addDays(today(), 7), ...(teacherId ? [teacherId, teacherId] : []));
