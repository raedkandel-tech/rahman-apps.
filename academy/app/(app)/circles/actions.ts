import { redirect } from "@/lib/nav";
import { get, run, tx, logActivity } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { optInt, optStr, str } from "@/lib/utils";

function read(fd: FormData) {
  const name = str(fd, "name");
  if (!name) throw new Error("اسم الحلقة مطلوب");
  const g = str(fd, "gender");
  return [
    name, optInt(fd, "program_id"), optStr(fd, "level"), ["male", "female"].includes(g) ? g : "mixed",
    optStr(fd, "days"), optStr(fd, "time"), optInt(fd, "capacity"), str(fd, "status") === "inactive" ? "inactive" : "active", optStr(fd, "notes"),
  ] as const;
}
const teacherIds = (fd: FormData) => [...new Set(fd.getAll("teacher_ids").map((x) => Number(x)).filter((n) => n > 0))];

export function setCircleTeachers(circleId: number, ids: number[]) {
  run("DELETE FROM circle_teachers WHERE circle_id = ?", circleId);
  for (const t of ids) run("INSERT OR IGNORE INTO circle_teachers (circle_id, teacher_id) VALUES (?, ?)", circleId, t);
}

export async function createCircle(fd: FormData) {
  const u = requireUser("circles_edit");
  const v = read(fd);
  const id = tx(() => {
    const r = run(`INSERT INTO circles (name, program_id, level, gender, days, time, capacity, status, notes) VALUES (?,?,?,?,?,?,?,?,?)`, ...v);
    setCircleTeachers(r.lastInsertRowid, teacherIds(fd));
    return r.lastInsertRowid;
  });
  logActivity(u.id, `إضافة حلقة: ${v[0]}`);
  redirect(`/circles/view?id=${id}&ok=${encodeURIComponent("تمت إضافة الحلقة")}`);
}

export async function updateCircle(id: number, fd: FormData) {
  const u = requireUser("circles_edit");
  const v = read(fd);
  tx(() => {
    run(`UPDATE circles SET name=?, program_id=?, level=?, gender=?, days=?, time=?, capacity=?, status=?, notes=? WHERE id=?`, ...v, id);
    setCircleTeachers(id, teacherIds(fd));
  });
  logActivity(u.id, `تعديل حلقة: ${v[0]}`);
  redirect(`/circles/view?id=${id}&ok=${encodeURIComponent("تم حفظ التعديلات")}`);
}

export async function deleteCircle(id: number) {
  const u = requireUser("circles_edit");
  const c = get<{ name: string }>("SELECT name FROM circles WHERE id = ?", id);
  run("DELETE FROM circles WHERE id = ?", id);
  logActivity(u.id, `حذف حلقة: ${c?.name ?? id}`);
  redirect(`/circles?ok=${encodeURIComponent("تم حذف الحلقة (بقي طلابها بدون حلقة)")}`);
}

/** Add existing students to a circle (from the circle page). */
export async function addStudentsToCircle(id: number, fd: FormData) {
  requireUser("students_edit");
  const ids = fd.getAll("student_ids").map(Number).filter((n) => n > 0);
  tx(() => { for (const s of ids) run("UPDATE students SET circle_id = ? WHERE id = ?", id, s); });
  redirect(`/circles/view?id=${id}&ok=${encodeURIComponent(`تمت إضافة ${ids.length} طالب إلى الحلقة`)}`);
}
export async function removeFromCircle(id: number, studentId: number) {
  requireUser("students_edit");
  run("UPDATE students SET circle_id = NULL WHERE id = ? AND circle_id = ?", studentId, id);
  redirect(`/circles/view?id=${id}&ok=${encodeURIComponent("تم إخراج الطالب من الحلقة")}`);
}
