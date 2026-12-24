import { redirect } from "@/lib/nav";
import { hasTable, restoreBytes, saveNow } from "@/lib/sqlite";
import { get, run, logActivity } from "@/lib/db";
import { createSession, destroySession, hashPassword, verifyPassword } from "@/lib/auth";
import { str } from "@/lib/utils";
import { cloud, cloudProfile, cloudSignIn, cloudSignOut, isCloudHash, localRoleFor, loginToEmail, makeCloudHash, parseCloudHash, type CloudLogin } from "@/lib/cloud";
import { cloudSpace, mySpaces, openFromCloud } from "@/lib/cloudStore";

export type LoginState = { error?: string };

type LocalUser = { id: number; password_hash: string; active: number };

export async function loginAction(_: LoginState, fd: FormData): Promise<LoginState> {
  const username = str(fd, "username").toLowerCase();
  const password = str(fd, "password");
  if (!username || !password) return { error: "أدخل اسم المستخدم وكلمة المرور" };
  const local = get<LocalUser>("SELECT id, password_hash, active FROM users WHERE lower(username) = ?", username);

  // 1) an ordinary account on this device
  if (local && !isCloudHash(local.password_hash) && (await verifyPassword(password, local.password_hash))) {
    if (!local.active) return { error: "هذا الحساب موقوف، راجع المدير" };
    return enter(local.id);
  }

  // 2) a school account (checked online so a disabled account stops at once)
  const email = local && isCloudHash(local.password_hash) ? parseCloudHash(local.password_hash).email : loginToEmail(username);
  const r = await cloudSignIn(email, password);
  if (r.ok && r.roles.length && r.roles.every((x) => x === "student")) {
    await cloudSignOut();
    return { error: "هذا حساب طالب: يُستخدم في تطبيق «رفيق الحفظ» لإرسال التسميع إلى الشيخ" };
  }
  if (r.ok) return finishCloud(r, username, password);
  if (r.reason === "disabled" && local && isCloudHash(local.password_hash)) run("UPDATE users SET active = 0 WHERE id = ?", local.id);
  // offline: a school account that already opened on this device may open with the same password
  if (r.reason === "offline" && local && isCloudHash(local.password_hash) && (await verifyPassword(password, local.password_hash))) {
    if (!local.active) return { error: "هذا الحساب موقوف، راجع المدير" };
    return enter(local.id);
  }
  return { error: r.reason === "offline" && !local ? "لا يوجد اتصال بالإنترنت للتحقق من حساب المدرسة" : r.message };
}

async function enter(id: number): Promise<never> {
  await createSession(id);
  logActivity(id, "تسجيل دخول");
  redirect("/");
}

/** a fresh phone: the academy's data comes back from the server, then the account opens */
async function finishCloud(r: Extract<CloudLogin, { ok: true }>, username: string, password: string | null): Promise<LoginState> {
  const fresh = get<{ c: number }>("SELECT COUNT(*) AS c FROM users")!.c === 0;
  if (fresh && !cloudSpace()) {
    let restored = false;
    try {
      const spaces = await mySpaces();
      if (spaces.length) { await openFromCloud(spaces[0]); restored = true; }
    } catch (e) {
      return { error: "تم الدخول، لكن تعذّر تنزيل بيانات الأكاديمية: " + (e as Error).message };
    }
    if (restored) {
      // the whole page is redrawn with the new data: open it with a full navigation
      const id = await linkLocal(r, username, password);
      await createSession(id);
      logActivity(id, "تسجيل دخول (جهاز جديد — نُزّلت البيانات من الخادم)");
      await saveNow(); // written to the phone before the page reloads
      window.location.replace("/");
      return new Promise<LoginState>(() => {});
    }
  }
  return enter(await linkLocal(r, username, password));
}

/** back from Google: the school account linked to this Google account opens */
export async function googleFinish(): Promise<LoginState> {
  const { data } = await cloud().auth.getSession();
  const u = data.session?.user;
  if (!u) return { error: "لم يكتمل الدخول بحساب Google، حاول مرة أخرى" };
  const r = await cloudProfile(u.id, u.email ?? "");
  if (!r.ok) return { error: r.message };
  if (r.roles.length && r.roles.every((x) => x === "student")) {
    await cloudSignOut();
    return { error: "هذا حساب طالب: يُستخدم في تطبيق «رفيق الحفظ»" };
  }
  return finishCloud(r, (u.email ?? "google").toLowerCase(), null);
}

/** Creates or refreshes the device copy of a school account and returns its local id. */
async function linkLocal(r: Extract<CloudLogin, { ok: true }>, username: string, password: string | null): Promise<number> {
  const linkedRow = get<{ id: number; password_hash: string }>("SELECT id, password_hash FROM users WHERE password_hash LIKE ?", `cloud|${r.id}|%`);
  // Google: keep the password already saved on this device (for opening offline), if any
  const localPart = password ? await hashPassword(password) : linkedRow ? parseCloudHash(linkedRow.password_hash).local : "";
  const hash = makeCloudHash(r.id, linkedRow && !password ? parseCloudHash(linkedRow.password_hash).email : r.email, localPart);
  const role = localRoleFor(r.roles, r.isFounder);
  const linked = get<{ id: number }>("SELECT id FROM users WHERE password_hash LIKE ?", `cloud|${r.id}|%`);
  if (linked) {
    run("UPDATE users SET name = ?, role = ?, password_hash = ?, active = 1 WHERE id = ?", r.name, role, hash, linked.id);
    return linked.id;
  }
  let uname = username;
  if (get("SELECT 1 FROM users WHERE lower(username) = ?", uname)) uname = r.email;
  if (get("SELECT 1 FROM users WHERE lower(username) = ?", uname)) uname = `${r.email}#${r.id.slice(0, 4)}`;
  const ins = run("INSERT INTO users (name, username, password_hash, role) VALUES (?, ?, ?, ?)", r.name, uname, hash, role);
  return Number(ins.lastInsertRowid);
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
  // a teacher's phone: leaving removes the academy's data from it (after sending what is left)
  const share = await import("@/lib/share");
  if (share.teacherMode()) {
    if (!confirm("الخروج من جهاز المعلم؟ ستُحذف بيانات الحلقات من هذا الجوال، ويمكنك الدخول لاحقاً بالرمز نفسه.")) return;
    await share.teacherRound();
    await share.leaveTeacherMode();
    window.location.replace("/teacher/");
    return;
  }
  await destroySession();
  // a device whose data is kept on the server stays connected (so nothing waits unsent)
  if (!cloudSpace()) await cloudSignOut();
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
