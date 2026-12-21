import { redirect } from "@/lib/nav";
import { get, run, logActivity } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { monthLabel, num, optInt, optStr, str, today } from "@/lib/utils";

export async function createExpense(fd: FormData) {
  const u = await requireUser("finance");
  const amount = num(fd, "amount");
  if (amount <= 0) throw new Error("أدخل مبلغاً صحيحاً");
  run(
    "INSERT INTO expenses (category, description, amount, method, date, teacher_id, period, created_by) VALUES (?,?,?,?,?,?,?,?)",
    str(fd, "category") || "إدارية ومتفرقة", optStr(fd, "description"), amount, optStr(fd, "method"),
    str(fd, "date") || today(), optInt(fd, "teacher_id"), optStr(fd, "period"), u.id,
  );
  logActivity(u.id, `مصروف ${amount}`);
  const back = str(fd, "back") || "/expenses";
  redirect(`${back}${back.includes("?") ? "&" : "?"}ok=${encodeURIComponent("تم تسجيل المصروف")}`);
}

/** Pay a teacher the remaining amount for a period in one click. */
export async function payTeacher(fd: FormData) {
  const u = await requireUser("finance");
  const teacherId = Number(str(fd, "teacher_id"));
  const period = str(fd, "period");
  const amount = num(fd, "amount");
  if (!teacherId || amount <= 0) throw new Error("مبلغ غير صالح");
  const t = get<{ name: string }>("SELECT name FROM teachers WHERE id = ?", teacherId);
  run(
    "INSERT INTO expenses (category, description, amount, method, date, teacher_id, period, created_by) VALUES (?,?,?,?,?,?,?,?)",
    "رواتب المعلمين", `راتب ${t?.name ?? ""} — ${monthLabel(period)}`, amount, optStr(fd, "method"), today(), teacherId, period, u.id,
  );
  logActivity(u.id, `صرف راتب ${t?.name} ${amount}`);
  redirect(`/payroll?period=${period}&ok=${encodeURIComponent(`تم صرف ${amount} لـ ${t?.name ?? ""}`)}`);
}

export async function deleteExpense(id: number) {
  const u = await requireUser("finance");
  run("DELETE FROM expenses WHERE id = ?", id);
  logActivity(u.id, `حذف مصروف #${id}`);
  redirect(`/expenses?ok=${encodeURIComponent("تم حذف المصروف")}`);
}
