import { redirect } from "@/lib/nav";
import { requireUser } from "@/lib/auth";
import { get, run, setSetting } from "@/lib/db";
import { WALLET_KINDS, curOk, num, str } from "@/lib/utils";

export async function addWallet(fd: FormData) {
  await requireUser();
  const name = str(fd, "name");
  if (name) run("INSERT INTO wallets (name, kind, currency, opening_balance, sort) VALUES (?,?,?,?, (SELECT COALESCE(MAX(sort),0)+1 FROM wallets))",
    name, WALLET_KINDS[str(fd, "kind")] ? str(fd, "kind") : "other", curOk(str(fd, "currency")), num(fd, "opening"));
  redirect("/wallets?ok=" + encodeURIComponent("تمت إضافة المحفظة"));
}
export async function updateWallet(id: number, fd: FormData) {
  await requireUser();
  run("UPDATE wallets SET name = ?, kind = ?, currency = ?, opening_balance = ?, active = ? WHERE id = ?", str(fd, "name"), str(fd, "kind"), curOk(str(fd, "currency")), num(fd, "opening"), fd.get("active") ? 1 : 0, id);
  redirect(`/wallets/view?id=${id}&ok=` + encodeURIComponent("تم الحفظ"));
}
/** Reconcile: set the real balance, the difference is recorded as income/expense "تسوية". */
export async function reconcile(id: number, current: number, fd: FormData) {
  await requireUser();
  const real = num(fd, "real", NaN);
  if (!Number.isFinite(real)) redirect(`/wallets/view?id=${id}`);
  const diff = real - current;
  if (Math.abs(diff) > 0.001) {
    const cat = get<{ id: number }>("SELECT id FROM categories WHERE name = ? AND type = ?", diff > 0 ? "دخل آخر" : "مصاريف أخرى", diff > 0 ? "income" : "expense");
    run("INSERT INTO transactions (date, type, amount, wallet_id, category_id, note) VALUES (date('now','localtime'), ?, ?, ?, ?, 'تسوية الرصيد (فرق جرد)')",
      diff > 0 ? "income" : "expense", Math.abs(diff), id, cat?.id ?? null);
  }
  redirect(`/wallets/view?id=${id}&ok=` + encodeURIComponent("تمت مطابقة الرصيد"));
}

/** The price of a gram of gold in dollars (to show what the saved gold is worth). */
export async function setGoldPrice(fd: FormData) {
  await requireUser();
  const v = num(fd, "price");
  setSetting("gold_price_usd", v > 0 ? String(v) : "0");
  redirect("/wallets?ok=" + encodeURIComponent("حُفظ سعر الغرام"));
}
export async function addGoldWallet() {
  await requireUser();
  if (!get("SELECT 1 FROM wallets WHERE currency = 'GOLD' AND active = 1"))
    run("INSERT INTO wallets (name, kind, currency, opening_balance, sort) VALUES ('ادخار الذهب', 'saving', 'GOLD', 0, (SELECT COALESCE(MAX(sort),0)+1 FROM wallets))");
  redirect("/wallets?ok=" + encodeURIComponent("أُضيفت محفظة الذهب. لشراء ذهب: «تحويل» من الدولار أو الليرة إليها"));
}
