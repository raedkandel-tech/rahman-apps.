import { redirect } from "@/lib/nav";
import { get, run, setSetting } from "@/lib/db";
import { hasTable, restoreBytes } from "@/lib/sqlite";
import { destroySession, hashPassword, requireUser, verifyPassword } from "@/lib/auth";
import { loadDemo, wipeAll } from "@/lib/demo";
import { CURRENCIES, str } from "@/lib/utils";

const back = (m: string, err = false): never => redirect(`/settings?${err ? "err" : "ok"}=${encodeURIComponent(m)}`);

export async function saveSettings(fd: FormData) {
  const u = requireUser();
  const cur = str(fd, "main_currency") === "USD" ? "USD" : "SYP";
  setSetting("main_currency", cur);
  setSetting("currency_symbol", CURRENCIES[cur].symbol);
  if (str(fd, "name")) run("UPDATE users SET name = ? WHERE id = ?", str(fd, "name"), u.id);
  back("تم الحفظ");
}
export async function changePassword(fd: FormData) {
  const u = requireUser();
  const row = get<{ password_hash: string }>("SELECT password_hash FROM users WHERE id = ?", u.id)!;
  if (!(await verifyPassword(str(fd, "old"), row.password_hash))) back("كلمة المرور الحالية غير صحيحة", true);
  if (str(fd, "new").length < 6) back("كلمة المرور الجديدة 6 أحرف على الأقل", true);
  run("UPDATE users SET password_hash = ? WHERE id = ?", await hashPassword(str(fd, "new")), u.id);
  back("تم تغيير كلمة المرور");
}
export async function restoreBackup(fd: FormData) {
  requireUser();
  const file = fd.get("file");
  if (!(file instanceof File) || file.size === 0) back("اختر ملف النسخة الاحتياطية", true);
  try {
    await restoreBytes(new Uint8Array(await (file as File).arrayBuffer()),
      (p) => ["wallets", "transactions", "users"].every((t) => hasTable(p, t)));
  } catch (e) { back((e as Error).message, true); }
  await destroySession();
  redirect("/login?ok=" + encodeURIComponent("تمت استعادة النسخة. سجّل الدخول بحسابك في النسخة"));
}
export async function demoAction() {
  requireUser();
  back(loadDemo());
}
export async function wipeAction(fd: FormData) {
  requireUser();
  if (str(fd, "confirm") !== "احذف") back("اكتب كلمة «احذف» للتأكيد", true);
  wipeAll();
  back("تم مسح الحركات والديون والأهداف");
}
