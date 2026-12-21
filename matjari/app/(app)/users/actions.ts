import { redirect } from "@/lib/nav";
import { requireUser, hashPassword, type Role } from "@/lib/auth";
import { get, run, logActivity } from "@/lib/db";
import { str } from "@/lib/utils";

const back = (m: string, err = false): never => redirect(`/users?${err ? "err" : "ok"}=${encodeURIComponent(m)}`);
const ROLES: Role[] = ["owner", "accountant", "cashier"];

export async function addUser(fd: FormData) {
  const u = await requireUser("users");
  const username = str(fd, "username").toLowerCase(), pw = str(fd, "password"), role = str(fd, "role") as Role;
  if (!str(fd, "name") || !username) back("الاسم واسم المستخدم مطلوبان", true);
  if (!/^[a-z0-9._-]+$/.test(username)) back("اسم المستخدم بالأحرف الإنجليزية والأرقام فقط", true);
  if (pw.length < 4) back("كلمة المرور 4 أحرف على الأقل", true);
  if (get("SELECT 1 FROM users WHERE username = ?", username)) back("اسم المستخدم مستخدم مسبقاً", true);
  run("INSERT INTO users (store_id, name, username, password_hash, role) VALUES (?,?,?,?,?)", u.store_id, str(fd, "name"), username, await hashPassword(pw), ROLES.includes(role) ? role : "cashier");
  logActivity(u.store_id, u.id, `إضافة مستخدم ${username}`);
  back("تمت إضافة المستخدم");
}
export async function updateUser(id: number, fd: FormData) {
  const u = await requireUser("users");
  const role = str(fd, "role") as Role;
  if (id === u.id && role !== "owner") back("لا يمكنك تغيير صلاحيتك أنت", true);
  run("UPDATE users SET name = ?, role = ? WHERE id = ? AND store_id = ?", str(fd, "name"), ROLES.includes(role) ? role : "cashier", id, u.store_id);
  const pw = str(fd, "password");
  if (pw) {
    if (pw.length < 4) back("كلمة المرور 4 أحرف على الأقل", true);
    run("UPDATE users SET password_hash = ? WHERE id = ? AND store_id = ?", await hashPassword(pw), id, u.store_id);
    run("DELETE FROM sessions WHERE user_id = ? AND user_id <> ?", id, u.id);
  }
  back("تم الحفظ");
}
export async function toggleUser(id: number) {
  const u = await requireUser("users");
  if (id === u.id) back("لا يمكنك إيقاف حسابك", true);
  run("UPDATE users SET active = 1 - active WHERE id = ? AND store_id = ?", id, u.store_id);
  run("DELETE FROM sessions WHERE user_id = ?", id);
  back("تم التحديث");
}
