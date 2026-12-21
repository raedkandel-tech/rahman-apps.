import { redirect } from "@/lib/nav";
import { hasTable, restoreBytes } from "@/lib/sqlite";
import { get, run, tx, logActivity } from "@/lib/db";
import { createSession, destroySession, hashPassword, verifyPassword } from "@/lib/auth";
import { str } from "@/lib/utils";

export type LoginState = { error?: string };

export async function loginAction(_: LoginState, fd: FormData): Promise<LoginState> {
  const u = get<{ id: number; store_id: number; password_hash: string; active: number }>(
    "SELECT id, store_id, password_hash, active FROM users WHERE lower(username) = ?", str(fd, "username").toLowerCase());
  if (!u || !(await verifyPassword(str(fd, "password"), u.password_hash))) return { error: "اسم المستخدم أو كلمة المرور غير صحيحة" };
  if (!u.active) return { error: "هذا الحساب موقوف" };
  await createSession(u.id);
  logActivity(u.store_id, u.id, "تسجيل دخول");
  redirect("/");
}

export async function setupAction(_: LoginState, fd: FormData): Promise<LoginState> {
  if (get<{ c: number }>("SELECT COUNT(*) AS c FROM users")!.c > 0) return { error: "تم الإعداد مسبقاً" };
  const store = str(fd, "store"), name = str(fd, "name"), username = str(fd, "username").toLowerCase(), pw = str(fd, "password");
  if (!store || !name || !username) return { error: "كل الحقول مطلوبة" };
  if (pw.length < 6) return { error: "كلمة المرور 6 أحرف على الأقل" };
  if (pw !== str(fd, "confirm")) return { error: "كلمتا المرور غير متطابقتين" };
  const ph = await hashPassword(pw);
  const userId = tx(() => {
    const sid = Number(run(
      "INSERT INTO stores (name, activity, receipt_footer, wa_debt_template) VALUES (?, ?, ?, ?)",
      store, str(fd, "activity") || "ألبسة رجالية وولادية وإكسسوارات",
      "شكراً لزيارتكم 🌸 الاستبدال خلال 7 أيام مع الإيصال",
      "مرحباً {الاسم}، نذكّرك بلطف بأن الرصيد المستحق لدى {المحل} هو {المبلغ}. شكراً لتعاملك معنا 🌸",
    ).lastInsertRowid);
    for (const c of ["قمصان", "بناطيل", "تيشيرتات", "جاكيتات", "ألبسة ولادية", "إكسسوارات", "أحذية"]) run("INSERT INTO categories (store_id, name) VALUES (?, ?)", sid, c);
    return Number(run("INSERT INTO users (store_id, name, username, password_hash, role) VALUES (?, ?, ?, ?, 'owner')", sid, name, username, ph).lastInsertRowid);
  });
  await createSession(userId);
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
      (p) => ["stores", "variants", "sales", "users"].every((t) => hasTable(p, t)));
  } catch (e) { go("err", (e as Error).message); }
  go("ok", "تمت استعادة النسخة. سجّل الدخول بحسابك في النسخة");
}
