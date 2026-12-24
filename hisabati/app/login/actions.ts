import { redirect } from "@/lib/nav";
import { hasTable, restoreBytes } from "@/lib/sqlite";
import { get, run, setSetting, tx } from "@/lib/db";
import { createSession, destroySession, hashPassword, verifyPassword } from "@/lib/auth";
import { DEFAULT_CATEGORIES, num, str } from "@/lib/utils";
import { backupNow, cloudHasCopy, googleSignOut, googleUser, linkedUid, restoreFromCloud, setLinked } from "@/lib/cloud";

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
  const id = seedNew(name, username, await hashPassword(pw), { cash: num(fd, "cash"), usd: num(fd, "usd"), gold: num(fd, "gold") });
  await createSession(id);
  redirect("/");
}

/** A new phone's starting data: the usual wallets, the items, and the owner. */
function seedNew(name: string, username: string, hash: string, o: { cash?: number; usd?: number; gold?: number } = {}) {
  return tx(() => {
    setSetting("currency_symbol", "ل.س");
    setSetting("main_currency", "SYP");
    // the usual Syrian pocket: liras in cash, dollars in cash, Sham Cash, and gold in grams
    run("INSERT INTO wallets (name, kind, currency, opening_balance, sort) VALUES ('ليرة نقداً', 'cash', 'SYP', ?, 1)", Math.max(0, o.cash ?? 0));
    run("INSERT INTO wallets (name, kind, currency, opening_balance, sort) VALUES ('دولار نقداً', 'cash', 'USD', ?, 2)", Math.max(0, o.usd ?? 0));
    run("INSERT INTO wallets (name, kind, currency, opening_balance, sort) VALUES ('شام كاش', 'ewallet', 'SYP', 0, 3)");
    run("INSERT INTO wallets (name, kind, currency, opening_balance, sort) VALUES ('ادخار الذهب', 'saving', 'GOLD', ?, 4)", Math.max(0, o.gold ?? 0));
    for (const c of DEFAULT_CATEGORIES) run("INSERT INTO categories (name, type, icon) VALUES (?,?,?)", c.name, c.type, c.icon);
    return Number(run("INSERT INTO users (name, username, password_hash) VALUES (?,?,?)", name, username, hash).lastInsertRowid);
  });
}

/**
 * Back from Google. New phone: the server copy comes back (or a fresh start). Phone with data:
 * it is tied to this Google account and its data is sent to the server (the server's older copy is kept aside).
 */
export async function googleFinish(): Promise<LoginState> {
  const me = await googleUser();
  if (!me) return { error: "لم يكتمل الدخول بحساب Google، حاول مرة أخرى" };
  const tied = linkedUid();
  if (tied && tied !== me.id) {
    await googleSignOut(); setLinked(tied);
    return { error: "هذا الجوال مربوط بحساب Google آخر" };
  }
  let hasCopy = false;
  try { hasCopy = await cloudHasCopy(); } catch (e) { return { error: (e as Error).message }; }
  const empty = !get("SELECT 1 FROM users LIMIT 1") || !get("SELECT 1 FROM transactions LIMIT 1");
  if (hasCopy && empty) {
    try { await restoreFromCloud("latest"); } catch (e) { return { error: (e as Error).message }; }
    setLinked(me.id);
  } else {
    if (!get("SELECT 1 FROM users LIMIT 1")) {
      const pw = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16)).join("");
      seedNew(me.name, me.email.toLowerCase() || "google", await hashPassword(pw));
    }
    setLinked(me.id);
    try { await backupNow(hasCopy && !tied); } catch { /* sent later by the automatic backup */ }
  }
  const u = get<{ id: number }>("SELECT id FROM users ORDER BY id LIMIT 1")!;
  await createSession(u.id);
  redirect(location.pathname.startsWith("/settings") ? "/settings?ok=" + encodeURIComponent("رُبط حساب Google ✓ النسخ صار تلقائياً") : "/");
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
