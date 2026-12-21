import { redirect } from "@/lib/nav";
import { requireUser } from "@/lib/auth";
import { run } from "@/lib/db";
import { num, optStr, str, today } from "@/lib/utils";

const back = (m: string): never => redirect("/goals?ok=" + encodeURIComponent(m));
export async function addGoal(fd: FormData) {
  await requireUser();
  const name = str(fd, "name"), target = num(fd, "target");
  if (!name || target <= 0) redirect("/goals?err=" + encodeURIComponent("اكتب الهدف والمبلغ"));
  run("INSERT INTO goals (name, icon, target, target_date) VALUES (?,?,?,?)", name, str(fd, "icon") || "🎯", target, optStr(fd, "target_date"));
  back("تمت إضافة الهدف");
}
export async function contribute(id: number, fd: FormData) {
  await requireUser();
  const amount = num(fd, "amount");
  if (amount) run("INSERT INTO goal_moves (goal_id, date, amount, note) VALUES (?,?,?,?)", id, today(), str(fd, "dir") === "out" ? -Math.abs(amount) : Math.abs(amount), optStr(fd, "note"));
  back(str(fd, "dir") === "out" ? "تم السحب من الهدف" : "أحسنت! تمت إضافة المبلغ للهدف 🎉");
}
export async function toggleGoal(id: number) {
  await requireUser();
  run("UPDATE goals SET done = 1 - done WHERE id = ?", id);
  back("تم التحديث");
}
export async function deleteGoal(id: number) {
  await requireUser();
  run("DELETE FROM goals WHERE id = ?", id);
  back("تم حذف الهدف");
}
