import { redirect } from "@/lib/nav";
import { run, logActivity } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { num, optStr, str } from "@/lib/utils";

export async function createExam(fd: FormData) {
  const u = await requireUser("exams");
  const sid = Number(str(fd, "student_id"));
  if (!sid) throw new Error("اختر الطالب");
  run("INSERT INTO exams (student_id, title, part, examiner, date, time, notes) VALUES (?,?,?,?,?,?,?)",
    sid, str(fd, "title") || "اختبار سبر", optStr(fd, "part"), optStr(fd, "examiner"), str(fd, "date"), optStr(fd, "time"), optStr(fd, "notes"));
  logActivity(u.id, `جدولة اختبار للطالب #${sid}`);
  redirect(`/exams?ok=${encodeURIComponent("تمت جدولة الاختبار")}`);
}

export async function recordResult(id: number, fd: FormData) {
  await requireUser("exams");
  const score = str(fd, "score") === "" ? null : num(fd, "score");
  run("UPDATE exams SET status = ?, score = ?, grade = ?, notes = COALESCE(?, notes) WHERE id = ?",
    str(fd, "status") || "scheduled", score, optStr(fd, "grade"), optStr(fd, "notes"), id);
  redirect(`/exams?ok=${encodeURIComponent("تم حفظ النتيجة")}`);
}

export async function deleteExam(id: number) {
  await requireUser("exams");
  run("DELETE FROM exams WHERE id = ?", id);
  redirect(`/exams?ok=${encodeURIComponent("تم حذف الاختبار")}`);
}
