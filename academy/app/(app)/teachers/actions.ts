import { redirect } from "@/lib/nav";
import { get, run, logActivity } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { num, optStr, str } from "@/lib/utils";

function read(fd: FormData) {
  const name = str(fd, "name");
  if (!name) throw new Error("الاسم مطلوب");
  return [
    name, str(fd, "gender") || "male", optStr(fd, "phone"), optStr(fd, "country"), optStr(fd, "specialty"), optStr(fd, "ijazah"),
    str(fd, "pay_type") === "monthly" ? "monthly" : "per_session", Math.max(0, num(fd, "pay_rate")),
    str(fd, "status") === "inactive" ? "inactive" : "active", optStr(fd, "join_date"), optStr(fd, "notes"),
  ] as const;
}

export async function createTeacher(fd: FormData) {
  const u = await requireUser("teachers_edit");
  const v = read(fd);
  const r = run(
    `INSERT INTO teachers (name, gender, phone, country, specialty, ijazah, pay_type, pay_rate, status, join_date, notes)
     VALUES (?,?,?,?,?,?,?,?,?,?,?)`, ...v);
  logActivity(u.id, `إضافة معلم: ${v[0]}`);
  redirect(`/teachers/view?id=${r.lastInsertRowid}&ok=${encodeURIComponent("تمت إضافة المعلم")}`);
}

export async function updateTeacher(id: number, fd: FormData) {
  const u = await requireUser("teachers_edit");
  const v = read(fd);
  run(`UPDATE teachers SET name=?, gender=?, phone=?, country=?, specialty=?, ijazah=?, pay_type=?, pay_rate=?, status=?, join_date=?, notes=? WHERE id=?`, ...v, id);
  logActivity(u.id, `تعديل معلم: ${v[0]}`);
  redirect(`/teachers/view?id=${id}&ok=${encodeURIComponent("تم حفظ التعديلات")}`);
}

export async function deleteTeacher(id: number) {
  const u = await requireUser("teachers_edit");
  const t = get<{ name: string }>("SELECT name FROM teachers WHERE id = ?", id);
  run("DELETE FROM teachers WHERE id = ?", id);
  logActivity(u.id, `حذف معلم: ${t?.name ?? id}`);
  redirect(`/teachers?ok=${encodeURIComponent("تم حذف المعلم (بقي طلابه بدون معلم)")}`);
}
