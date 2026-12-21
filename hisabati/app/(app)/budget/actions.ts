import { redirect } from "@/lib/nav";
import { requireUser } from "@/lib/auth";
import { all, get, run } from "@/lib/db";
import { num, optInt, str, today } from "@/lib/utils";

const back = (m: string, err = false): never => redirect(`/budget?${err ? "err" : "ok"}=${encodeURIComponent(m)}`);

export async function saveBudgets(fd: FormData) {
  await requireUser();
  for (const c of all<{ id: number }>("SELECT id FROM categories WHERE type = 'expense'")) {
    if (!fd.has(`b_${c.id}`)) continue;
    const v = num(fd, `b_${c.id}`);
    run("UPDATE categories SET budget = ? WHERE id = ?", v > 0 ? v : null, c.id);
  }
  back("تم حفظ الميزانية");
}
export async function addCategory(fd: FormData) {
  await requireUser();
  const name = str(fd, "name"), type = str(fd, "type") === "income" ? "income" : "expense";
  if (!name) back("اكتب اسم البند", true);
  if (get("SELECT 1 FROM categories WHERE name = ? AND type = ?", name, type)) back("البند موجود", true);
  run("INSERT INTO categories (name, type, icon, budget) VALUES (?,?,?,?)", name, type, str(fd, "icon") || (type === "income" ? "💰" : "📌"), num(fd, "budget") || null);
  back("تمت إضافة البند");
}
export async function toggleCategory(id: number) {
  await requireUser();
  run("UPDATE categories SET active = 1 - active WHERE id = ?", id);
  back("تم التحديث");
}
export async function addBill(fd: FormData) {
  await requireUser();
  const name = str(fd, "name"), amount = num(fd, "amount");
  if (!name || amount <= 0) back("اكتب الاسم والمبلغ", true);
  run("INSERT INTO bills (name, amount, day, category_id, wallet_id, type) VALUES (?,?,?,?,?,?)", name, amount, Math.min(28, Math.max(1, num(fd, "day", 1))),
    optInt(fd, "category_id"), optInt(fd, "wallet_id"), str(fd, "type") === "income" ? "income" : "expense");
  back("تمت إضافة الالتزام الشهري");
}
export async function deleteBill(id: number) {
  await requireUser();
  run("UPDATE bills SET active = 0 WHERE id = ?", id);
  back("تم إيقاف الالتزام");
}
/** Record this month's bill as a transaction in one click. */
export async function payBill(id: number, fd: FormData) {
  await requireUser();
  const b = get<{ name: string; amount: number; category_id: number | null; wallet_id: number | null; type: string }>("SELECT * FROM bills WHERE id = ?", id);
  if (!b) back("غير موجود", true);
  const wallet = optInt(fd, "wallet_id") ?? b!.wallet_id ?? get<{ id: number }>("SELECT id FROM wallets WHERE active = 1 ORDER BY sort, id LIMIT 1")?.id;
  run("INSERT INTO transactions (date, type, amount, wallet_id, category_id, bill_id, note) VALUES (?,?,?,?,?,?,?)",
    today(), b!.type, num(fd, "amount") || b!.amount, wallet ?? null, b!.category_id, id, b!.name);
  const ret = str(fd, "back");
  redirect(`${ret === "/" ? "/" : "/budget"}?ok=${encodeURIComponent(`تم تسجيل «${b!.name}»`)}`);
}
