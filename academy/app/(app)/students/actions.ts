import { redirect } from "@/lib/nav";
import { get, run, logActivity } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { num, optInt, optStr, str } from "@/lib/utils";

function readStudent(fd: FormData) {
  const name = str(fd, "name");
  if (!name) throw new Error("اسم الطالب مطلوب");
  const planId = optInt(fd, "plan_id");
  let fee = num(fd, "monthly_fee", -1);
  if (fee < 0 && planId) fee = get<{ f: number }>("SELECT monthly_fee AS f FROM plans WHERE id = ?", planId)?.f ?? 0;
  return [
    name,
    str(fd, "gender") || "male",
    optStr(fd, "phone"),
    optStr(fd, "guardian_name"),
    optStr(fd, "country"),
    optInt(fd, "birth_year"),
    optInt(fd, "program_id"),
    planId,
    optInt(fd, "teacher_id"),
    Math.max(0, fee),
    Math.max(0, num(fd, "discount")),
    str(fd, "status") || "active",
    optStr(fd, "join_date"),
    optStr(fd, "progress"),
    optStr(fd, "notes"),
    optInt(fd, "circle_id"),
  ] as const;
}

export async function createStudent(fd: FormData) {
  const u = await requireUser("students_edit");
  const v = readStudent(fd);
  const r = run(
    `INSERT INTO students (name, gender, phone, guardian_name, country, birth_year, program_id, plan_id, teacher_id,
       monthly_fee, discount, status, join_date, progress, notes, circle_id) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    ...v,
  );
  logActivity(u.id, `إضافة طالب: ${v[0]}`);
  redirect(`/students/view?id=${r.lastInsertRowid}&ok=${encodeURIComponent("تمت إضافة الطالب بنجاح")}`);
}

export async function updateStudent(id: number, fd: FormData) {
  const u = await requireUser("students_edit");
  const v = readStudent(fd);
  run(
    `UPDATE students SET name=?, gender=?, phone=?, guardian_name=?, country=?, birth_year=?, program_id=?, plan_id=?, teacher_id=?,
       monthly_fee=?, discount=?, status=?, join_date=?, progress=?, notes=?, circle_id=? WHERE id=?`,
    ...v,
    id,
  );
  logActivity(u.id, `تعديل بيانات طالب: ${v[0]}`);
  redirect(`/students/view?id=${id}&ok=${encodeURIComponent("تم حفظ التعديلات")}`);
}

export async function deleteStudent(id: number) {
  const u = await requireUser("students_edit");
  const s = get<{ name: string }>("SELECT name FROM students WHERE id = ?", id);
  run("DELETE FROM students WHERE id = ?", id);
  logActivity(u.id, `حذف طالب: ${s?.name ?? id}`);
  redirect(`/students?ok=${encodeURIComponent("تم حذف الطالب وجميع سجلاته")}`);
}
