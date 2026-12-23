import { redirect } from "@/lib/nav";
import { get, run, logActivity } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { optInt, optStr, str, today } from "@/lib/utils";
import { readRanges } from "@/lib/progress";
import { rangeLabel } from "@/lib/suras";

export async function createReport(fd: FormData) {
  const u = await requireUser("reports");
  const studentId = Number(str(fd, "student_id"));
  if (!studentId) throw new Error("اختر الطالب");
  let teacherId = optInt(fd, "teacher_id");
  if (u.role === "teacher") {
    teacherId = u.teacher_id;
    const own = get<{ c: number }>("SELECT COUNT(*) AS c FROM students WHERE id = ? AND (teacher_id = ? OR circle_id IN (SELECT circle_id FROM circle_teachers WHERE teacher_id = ?))", studentId, teacherId ?? -1, teacherId ?? -1)!.c;
    if (!own) throw new Error("هذا الطالب ليس من طلابك");
  }
  if (!teacherId) teacherId = get<{ t: number | null }>("SELECT teacher_id AS t FROM students WHERE id = ?", studentId)?.t ?? null;
  const g = readRanges(fd);
  const attendance = str(fd, "attendance") || "present";
  const r = run(
    `INSERT INTO session_reports (student_id, teacher_id, date, attendance, lesson, memorization, revision, rating, homework, notes,
       uid, mem_sura, mem_from, mem_to, mem_ayat, rev_sura, rev_from, rev_to, rev_ayat) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    studentId, teacherId, str(fd, "date") || today(), attendance, optStr(fd, "lesson"), g.memText,
    g.revText, optStr(fd, "rating"), optStr(fd, "homework"), optStr(fd, "notes"),
    crypto.randomUUID(), g.mem.sura, g.mem.from, g.mem.to, g.mem.ayat, g.rev.sura, g.rev.from, g.rev.to, g.rev.ayat,
  );
  // the student's "current progress" follows the last memorized range unless written by hand
  const progress = optStr(fd, "progress") ?? (g.mem.sura && attendance === "present" ? `آخر حفظ: ${rangeLabel(g.mem.sura, g.mem.from, g.mem.to)}` : null);
  if (progress) run("UPDATE students SET progress = ? WHERE id = ?", progress, studentId);
  const sn = get<{ n: string }>("SELECT name AS n FROM students WHERE id = ?", studentId)?.n ?? `#${studentId}`;
  logActivity(u.id, `تقرير حصة: ${sn}`, "session_reports", Number(r.lastInsertRowid), [g.memText && `حفظ: ${g.memText}`, g.revText && `مراجعة: ${g.revText}`].filter(Boolean).join(" · ") || null);
  redirect(`/reports?new=1&ok=${encodeURIComponent("تم حفظ التقرير — يمكنك إضافة تقرير آخر")}`);
}

export async function deleteReport(id: number) {
  const u = await requireUser("reports");
  const old = get<{ date: string; name: string; teacher_id: number | null }>("SELECT r.date, s.name, r.teacher_id FROM session_reports r JOIN students s ON s.id = r.student_id WHERE r.id = ?", id);
  if (old && (u.role !== "teacher" || old.teacher_id === u.teacher_id)) logActivity(u.id, `حذف تقرير حصة: ${old.name}`, "session_reports", id, old.date);
  if (u.role === "teacher") run("DELETE FROM session_reports WHERE id = ? AND teacher_id = ?", id, u.teacher_id ?? -1);
  else run("DELETE FROM session_reports WHERE id = ?", id);
  redirect(`/reports?ok=${encodeURIComponent("تم حذف التقرير")}`);
}
