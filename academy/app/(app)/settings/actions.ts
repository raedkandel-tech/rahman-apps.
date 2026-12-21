import { redirect } from "@/lib/nav";
import * as XLSX from "xlsx";
import { all, get, run, setSetting, logActivity } from "@/lib/db";
import { hasTable, restoreBytes } from "@/lib/sqlite";
import { destroySession, hashPassword, requireUser, verifyPassword } from "@/lib/auth";
import { loadDemoData, wipeData } from "@/lib/demo";
import { num, str } from "@/lib/utils";

const back = (m: string, tab = ""): never => redirect(`/settings${tab ? `?tab=${tab}&` : "?"}ok=${encodeURIComponent(m)}`);

const KEYS = ["academy_name", "academy_slogan", "director", "phone", "email", "whatsapp_group", "currency", "currency_symbol",
  "invoice_prefix", "receipt_prefix", "certificate_prefix", "invoice_due_days", "invoice_footer", "wa_reminder"];

export async function saveSettings(fd: FormData) {
  const u = await requireUser("settings");
  for (const k of KEYS) if (fd.has(k)) setSetting(k, str(fd, k));
  logActivity(u.id, "تعديل الإعدادات");
  back("تم حفظ الإعدادات");
}

export async function addProgram(fd: FormData) {
  await requireUser("settings");
  const n = str(fd, "name");
  if (n) run("INSERT OR IGNORE INTO programs (name, description) VALUES (?, ?)", n, str(fd, "description") || null);
  back("تمت إضافة البرنامج", "programs");
}
export async function toggleProgram(id: number) {
  await requireUser("settings");
  run("UPDATE programs SET active = 1 - active WHERE id = ?", id);
  back("تم التحديث", "programs");
}
export async function addPlan(fd: FormData) {
  await requireUser("settings");
  const n = str(fd, "name");
  if (n) run("INSERT INTO plans (name, sessions_per_week, monthly_fee) VALUES (?,?,?)", n, Math.max(1, num(fd, "sessions_per_week", 2)), Math.max(0, num(fd, "monthly_fee")));
  back("تمت إضافة الباقة", "programs");
}
export async function updatePlan(id: number, fd: FormData) {
  await requireUser("settings");
  const fee = Math.max(0, num(fd, "monthly_fee"));
  run("UPDATE plans SET name = ?, sessions_per_week = ?, monthly_fee = ? WHERE id = ?", str(fd, "name"), Math.max(1, num(fd, "sessions_per_week", 2)), fee, id);
  if (str(fd, "apply") === "1") run("UPDATE students SET monthly_fee = ? WHERE plan_id = ?", fee, id);
  back(str(fd, "apply") === "1" ? "تم تحديث الباقة ورسوم طلابها" : "تم تحديث الباقة", "programs");
}
export async function togglePlan(id: number) {
  await requireUser("settings");
  run("UPDATE plans SET active = 1 - active WHERE id = ?", id);
  back("تم التحديث", "programs");
}

// ---------- account ----------
export async function changePassword(fd: FormData) {
  const u = requireUser("settings");
  const row = get<{ password_hash: string }>("SELECT password_hash FROM users WHERE id = ?", u.id)!;
  if (!(await verifyPassword(str(fd, "old"), row.password_hash))) back("كلمة المرور الحالية غير صحيحة", "backup");
  if (str(fd, "new").length < 6) back("كلمة المرور الجديدة 6 أحرف على الأقل", "backup");
  run("UPDATE users SET password_hash = ? WHERE id = ?", await hashPassword(str(fd, "new")), u.id);
  back("تم تغيير كلمة المرور", "backup");
}

// ---------- backup ----------
export async function restoreBackup(fd: FormData) {
  requireUser("settings");
  const file = fd.get("file");
  if (!(file instanceof File) || file.size === 0) back("اختر ملف النسخة الاحتياطية", "backup");
  try {
    await restoreBytes(new Uint8Array(await (file as File).arrayBuffer()),
      (p) => ["students", "invoices", "users"].every((t) => hasTable(p, t)));
  } catch (e) { back((e as Error).message, "backup"); }
  await destroySession();
  redirect("/login?ok=" + encodeURIComponent("تمت استعادة النسخة. سجّل الدخول بحسابك في النسخة"));
}

export async function demoData() {
  const u = await requireUser("settings");
  const msg = loadDemoData();
  logActivity(u.id, "تحميل بيانات تجريبية");
  back(msg, "data");
}

export async function wipeAll(fd: FormData) {
  const u = await requireUser("settings");
  if (str(fd, "confirm") !== "احذف") back("اكتب كلمة «احذف» للتأكيد", "data");
  wipeData();
  logActivity(u.id, "مسح جميع البيانات");
  back("تم مسح البيانات", "data");
}

/** Import students from Excel: columns الاسم، الهاتف، الدولة، البرنامج، المعلم، الرسوم، ولي الأمر، ملاحظات */
export async function importStudents(fd: FormData) {
  const u = await requireUser("settings");
  const file = fd.get("file");
  if (!(file instanceof File) || file.size === 0) back("اختر ملف Excel", "data");
  const wb = XLSX.read(await (file as File).arrayBuffer(), { type: "array" });
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[wb.SheetNames[0]], { defval: "" });
  const col = (r: Record<string, unknown>, ...names: string[]) => {
    for (const n of names) for (const k of Object.keys(r)) if (k.trim() === n) return String(r[k] ?? "").trim();
    return "";
  };
  const programs = new Map(all<{ id: number; name: string }>("SELECT id, name FROM programs").map((p) => [p.name, p.id]));
  const teachers = new Map(all<{ id: number; name: string }>("SELECT id, name FROM teachers").map((t) => [t.name, t.id]));
  let added = 0, skipped = 0;
  for (const r of rows) {
    const name = col(r, "الاسم", "الاسم الكامل", "اسم الطالب", "name");
    if (!name) { skipped++; continue; }
    const phone = col(r, "الهاتف", "رقم واتساب", "واتساب", "phone") || null;
    if (phone && get("SELECT 1 FROM students WHERE name = ? AND phone = ?", name, phone)) { skipped++; continue; }
    let teacherId = teachers.get(col(r, "المعلم", "المعلم/ة", "teacher")) ?? null;
    const tName = col(r, "المعلم", "المعلم/ة", "teacher");
    if (!teacherId && tName) { teacherId = Number(run("INSERT INTO teachers (name) VALUES (?)", tName).lastInsertRowid); teachers.set(tName, teacherId); }
    const fee = parseFloat(col(r, "الرسوم", "الرسوم الشهرية", "المبلغ", "fee").replace(/[^\d.]/g, "")) || 0;
    run("INSERT INTO students (name, phone, country, program_id, teacher_id, monthly_fee, guardian_name, notes, status, join_date) VALUES (?,?,?,?,?,?,?,?, 'active', date('now'))",
      name, phone, col(r, "الدولة", "country") || null, programs.get(col(r, "البرنامج", "program")) ?? null, teacherId, fee,
      col(r, "ولي الأمر") || null, col(r, "ملاحظات", "notes") || null);
    added++;
  }
  logActivity(u.id, `استيراد ${added} طالب من Excel`);
  back(`تم استيراد ${added} طالب${skipped ? ` (تم تجاوز ${skipped} صف فارغ أو مكرر)` : ""}`, "data");
}
