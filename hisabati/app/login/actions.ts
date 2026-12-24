import { redirect } from "@/lib/nav";
import { hasTable, restoreBytes } from "@/lib/sqlite";
import { get, run, setSetting, tx } from "@/lib/db";
import { createSession, destroySession, hashPassword, verifyPassword } from "@/lib/auth";
import { DEFAULT_CATEGORIES, num, str } from "@/lib/utils";

export type LoginState = { error?: string };

export async function loginAction(_: LoginState, fd: FormData): Promise<LoginState> {
  const u = get<{ id: number; password_hash: string }>("SELECT id, password_hash FROM users WHERE lower(username) = ?", str(fd, "username").toLowerCase());
  if (!u || !(await verifyPassword(str(fd, "password"), u.password_hash))) return { error: "اسم المستخدم أو كلمة المرور غير صحيحة" };
  await createSession(u.id);
  redirect("/");
}

export async function setupAction(_: LoginState, fd: FormData): Promise<LoginState> {
  if (get<{ c: number }>("SELECT COUNT(*) AS c FROM users")!.c > 0) return { error: "تم الإعداد مسبقاً" };
  const name = str(fd, "name"), username = str(fd, "username").toLowerCase(), pw = str(fd, "password");
  if (!name || !username) return { error: "الاسم واسم المستخدم مطلوبان" };
  if (pw.length < 6) return { error: "كلمة المرور 6 أحرف على الأقل" };
  if (pw !== str(fd, "confirm")) return { error: "كلمتا المرور غير متطابقتين" };
  const ph = await hashPassword(pw);
  const id = tx(() => {
    setSetting("currency_symbol", "ل.س");
    setSetting("main_currency", "SYP");
    // the usual Syrian pocket: liras in cash, dollars in cash, and Sham Cash
    run("INSERT INTO wallets (name, kind, currency, opening_balance, sort) VALUES ('ليرة نقداً', 'cash', 'SYP', ?, 1)", Math.max(0, num(fd, "cash")));
    run("INSERT INTO wallets (name, kind, currency, opening_balance, sort) VALUES ('دولار نقداً', 'cash', 'USD', ?, 2)", Math.max(0, num(fd, "usd")));
    run("INSERT INTO wallets (name, kind, currency, opening_balance, sort) VALUES ('شام كاش', 'ewallet', 'SYP', 0, 3)");
    for (const c of DEFAULT_CATEGORIES) run("INSERT INTO categories (name, type, icon) VALUES (?,?,?)", c.name, c.type, c.icon);
    return Number(run("INSERT INTO users (name, username, password_hash) VALUES (?,?,?)", name, username, ph).lastInsertRowid);
  });
  await createSession(id);
  redirect("/");
}

export async function logoutAction() {
  await destroySession();
  redirect("/login");
}

/** First run on a new phone: bring back a backup (from the phone or from the computer version). */
export async function restoreFirstRun(fd: FormData) {
  if (get<{ c: number }>("SELECT COUNT(*) AS c FROM users")!.c > 0) redirect("/login");
  const file = fd.get("file");
  const go = (k: string, m: string): never => redirect(`/login?${k}=${encodeURIComponent(m)}`);
  if (!(file instanceof File) || file.size === 0) go("err", "اختر ملف النسخة الاحتياطية أولاً");
  try {
    await restoreBytes(new Uint8Array(await (file as File).arrayBuffer()),
      (p) => ["wallets", "transactions", "users"].every((t) => hasTable(p, t)));
  } catch (e) { go("err", (e as Error).message); }
  go("ok", "تمت استعادة النسخة. سجّل الدخول بحسابك في النسخة");
}
