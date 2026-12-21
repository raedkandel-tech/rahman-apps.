import { redirect } from "@/lib/nav";
import { get, run, logActivity } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { optInt, optStr, str, today } from "@/lib/utils";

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
  run(
    `INSERT INTO session_reports (student_id, teacher_id, date, attendance, lesson, memorization, revision, rating, homework, notes) VALUES (?,?,?,?,?,?,?,?,?,?)`,
    studentId, teacherId, str(fd, "date") || today(), str(fd, "attendance") || "present", optStr(fd, "lesson"), optStr(fd, "memorization"),
    optStr(fd, "revision"), optStr(fd, "rating"), optStr(fd, "homework"), optStr(fd, "notes"),
  );
  const progress = optStr(fd, "progress");
  if (progress) run("UPDATE students SET progress = ? WHERE id = ?", progress, studentId);
  logActivity(u.id, `تقرير حصة للطالب #${studentId}`);
  redirect(`/reports?new=1&ok=${encodeURIComponent("تم حفظ التقرير — يمكنك إضافة تقرير آخر")}`);
}

export async function deleteReport(id: number) {
  const u = await requireUser("reports");
  if (u.role === "teacher") run("DELETE FROM session_reports WHERE id = ? AND teacher_id = ?", id, u.teacher_id ?? -1);
  else run("DELETE FROM session_reports WHERE id = ?", id);
  redirect(`/reports?ok=${encodeURIComponent("تم حذف التقرير")}`);
}
