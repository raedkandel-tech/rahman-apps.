import { redirect } from "@/lib/nav";
import { requireUser } from "@/lib/auth";
import { get, run } from "@/lib/db";
import { str } from "@/lib/utils";

const go = (fd: FormData, k: "ok" | "err", m: string): never => {
  const type = str(fd, "type") === "income" ? "income" : "expense";
  const back = str(fd, "back");
  redirect(`/categories?type=${type}${back.startsWith("/") && !back.startsWith("//") ? `&back=${encodeURIComponent(back)}` : ""}&${k}=${encodeURIComponent(m)}`);
};
const ICONS = /^\p{Extended_Pictographic}/u;

export async function addCat(fd: FormData) {
  await requireUser();
  const name = str(fd, "name").replace(/\s+/g, " "), type = str(fd, "type") === "income" ? "income" : "expense";
  if (!name) go(fd, "err", "اكتب اسم البند");
  const old = get<{ id: number; active: number }>("SELECT id, active FROM categories WHERE name = ? AND type = ?", name, type);
  if (old?.active) go(fd, "err", "هذا البند موجود");
  const icon = ICONS.test(str(fd, "icon")) ? str(fd, "icon") : type === "income" ? "💰" : "📌";
  if (old) run("UPDATE categories SET active = 1, icon = ? WHERE id = ?", icon, old.id);
  else run("INSERT INTO categories (name, type, icon) VALUES (?,?,?)", name, type, icon);
  const back = str(fd, "back");
  if (back.startsWith("/") && !back.startsWith("//")) redirect(back); // straight back to recording
  go(fd, "ok", "تمت إضافة البند");
}
export async function renameCat(id: number, fd: FormData) {
  await requireUser();
  const name = str(fd, "name").replace(/\s+/g, " ");
  const c = get<{ type: string }>("SELECT type FROM categories WHERE id = ?", id);
  if (!c || !name) go(fd, "err", "اكتب الاسم");
  if (get("SELECT 1 FROM categories WHERE name = ? AND type = ? AND id <> ?", name, c!.type, id)) go(fd, "err", "يوجد بند بهذا الاسم");
  run("UPDATE categories SET name = ?, icon = COALESCE(?, icon) WHERE id = ?", name, ICONS.test(str(fd, "icon")) ? str(fd, "icon") : null, id);
  go(fd, "ok", "تم الحفظ");
}
export async function hideCat(id: number, fd: FormData) {
  await requireUser();
  run("UPDATE categories SET active = 1 - active WHERE id = ?", id);
  go(fd, "ok", "تم");
}
