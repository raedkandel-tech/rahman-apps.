import { redirect } from "@/lib/nav";
import { hasTable, restoreBytes } from "@/lib/sqlite";
import { get, run, logActivity } from "@/lib/db";
import { createSession, destroySession, hashPassword, verifyPassword } from "@/lib/auth";
import { str } from "@/lib/utils";

export type LoginState = { error?: string };

export async function loginAction(_: LoginState, fd: FormData): Promise<LoginState> {
  const username = str(fd, "username").toLowerCase();
  const password = str(fd, "password");
  const u = get<{ id: number; password_hash: string; active: number }>(
    "SELECT id, password_hash, active FROM users WHERE lower(username) = ?",
    username,
  );
  if (!u || !(await verifyPassword(password, u.password_hash))) return { error: "اسم المستخدم أو كلمة المرور غير صحيحة" };
  if (!u.active) return { error: "هذا الحساب موقوف، راجع المدير" };
  await createSession(u.id);
  logActivity(u.id, "تسجيل دخول");
  redirect("/");
}

export async function setupAction(_: LoginState, fd: FormData): Promise<LoginState> {
  const count = get<{ c: number }>("SELECT COUNT(*) AS c FROM users")!.c;
  if (count > 0) return { error: "تم إنشاء حساب المدير مسبقاً" };
  const name = str(fd, "name");
  const username = str(fd, "username").toLowerCase();
  const password = str(fd, "password");
  if (!name || !username) return { error: "الاسم واسم المستخدم مطلوبان" };
  if (password.length < 6) return { error: "كلمة المرور يجب أن تكون 6 أحرف على الأقل" };
  if (password !== str(fd, "confirm")) return { error: "كلمتا المرور غير متطابقتين" };
  const r = run(
    "INSERT INTO users (name, username, password_hash, role) VALUES (?, ?, ?, 'admin')",
    name,
    username,
    await hashPassword(password),
  );
  await createSession(Number(r.lastInsertRowid));
  redirect("/");
}

export async function logoutAction() {
  await destroySession();
  redirect("/login");
}

/** First run on a new phone: bring back a backup (from a phone or from the computer version). */
export async function restoreFirstRun(fd: FormData) {
  if (get<{ c: number }>("SELECT COUNT(*) AS c FROM users")!.c > 0) redirect("/login");
  const file = fd.get("file");
  const go = (k: string, m: string): never => redirect(`/login?${k}=${encodeURIComponent(m)}`);
  if (!(file instanceof File) || file.size === 0) go("err", "اختر ملف النسخة الاحتياطية أولاً");
  try {
    await restoreBytes(new Uint8Array(await (file as File).arrayBuffer()),
      (p) => ["students", "invoices", "users"].every((t) => hasTable(p, t)));
  } catch (e) { go("err", (e as Error).message); }
  go("ok", "تمت استعادة النسخة. سجّل الدخول بحسابك في النسخة");
}
