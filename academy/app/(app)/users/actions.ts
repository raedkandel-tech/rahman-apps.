import { redirect } from "@/lib/nav";
import { get, run, logActivity } from "@/lib/db";
import { hashPassword, requireUser, type Role } from "@/lib/auth";
import { optInt, str } from "@/lib/utils";

const ROLES: Role[] = ["admin", "accountant", "staff", "teacher"];
const back = (m: string) => redirect(`/users?ok=${encodeURIComponent(m)}`);

export async function createUser(fd: FormData) {
  const u = await requireUser("users");
  const username = str(fd, "username").toLowerCase();
  const pw = str(fd, "password");
  const role = (ROLES.includes(str(fd, "role") as Role) ? str(fd, "role") : "staff") as Role;
  if (!str(fd, "name") || !username) back("الاسم واسم المستخدم مطلوبان");
  if (pw.length < 6) back("كلمة المرور قصيرة (6 أحرف على الأقل)");
  if (get("SELECT 1 FROM users WHERE lower(username) = ?", username)) back("اسم المستخدم مستخدم مسبقاً");
  run("INSERT INTO users (name, username, password_hash, role, teacher_id) VALUES (?,?,?,?,?)",
    str(fd, "name"), username, await hashPassword(pw), role, role === "teacher" ? optInt(fd, "teacher_id") : null);
  logActivity(u.id, `إضافة مستخدم ${username}`);
  back("تمت إضافة المستخدم");
}

export async function toggleUser(id: number) {
  const u = await requireUser("users");
  if (id === u.id) back("لا يمكنك إيقاف حسابك");
  run("UPDATE users SET active = 1 - active WHERE id = ?", id);
  run("DELETE FROM sessions WHERE user_id = ?", id);
  back("تم تحديث حالة الحساب");
}

export async function resetPassword(id: number, fd: FormData) {
  await requireUser("users");
  const pw = str(fd, "password");
  if (pw.length < 6) back("كلمة المرور قصيرة (6 أحرف على الأقل)");
  run("UPDATE users SET password_hash = ? WHERE id = ?", await hashPassword(pw), id);
  back("تم تغيير كلمة المرور");
}

export async function deleteUser(id: number) {
  const u = await requireUser("users");
  if (id === u.id) back("لا يمكنك حذف حسابك");
  run("DELETE FROM users WHERE id = ?", id);
  back("تم حذف المستخدم");
}
