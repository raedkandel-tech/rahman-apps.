import { redirect } from "@/lib/nav";
import { get, run, logActivity } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { num, optStr, str } from "@/lib/utils";

export async function createExam(fd: FormData) {
  const u = await requireUser("exams");
  const sid = Number(str(fd, "student_id"));
  if (!sid) throw new Error("اختر الطالب");
  const r = run("INSERT INTO exams (student_id, title, part, examiner, date, time, notes, uid) VALUES (?,?,?,?,?,?,?,?)",
    sid, str(fd, "title") || "اختبار سبر", optStr(fd, "part"), optStr(fd, "examiner"), str(fd, "date"), optStr(fd, "time"), optStr(fd, "notes"), crypto.randomUUID());
  const name = get<{ n: string }>("SELECT name AS n FROM students WHERE id = ?", sid)?.n ?? `#${sid}`;
  logActivity(u.id, `جدولة اختبار: ${name}`, "exams", Number(r.lastInsertRowid), str(fd, "date"));
  redirect(`/exams?ok=${encodeURIComponent("تمت جدولة الاختبار")}`);
}

export async function recordResult(id: number, fd: FormData) {
  const u = await requireUser("exams");
  const score = str(fd, "score") === "" ? null : num(fd, "score");
  run("UPDATE exams SET status = ?, score = ?, grade = ?, notes = COALESCE(?, notes) WHERE id = ?",
    str(fd, "status") || "scheduled", score, optStr(fd, "grade"), optStr(fd, "notes"), id);
  logActivity(u.id, `نتيجة اختبار #${id}`, "exams", id, [str(fd, "status"), score != null ? `${score}%` : "", optStr(fd, "grade") ?? ""].filter(Boolean).join(" · "));
  redirect(`/exams?ok=${encodeURIComponent("تم حفظ النتيجة")}`);
}

export async function deleteExam(id: number) {
  const u = await requireUser("exams");
  const e = get<{ title: string; date: string; name: string }>("SELECT e.title, e.date, s.name FROM exams e JOIN students s ON s.id = e.student_id WHERE e.id = ?", id);
  logActivity(u.id, `حذف اختبار: ${e?.name ?? id}`, "exams", id, e ? `${e.title} — ${e.date}` : null);
  run("DELETE FROM exams WHERE id = ?", id);
  redirect(`/exams?ok=${encodeURIComponent("تم حذف الاختبار")}`);
}
