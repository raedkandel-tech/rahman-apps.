import { redirect } from "@/lib/nav";
import { requireUser } from "@/lib/auth";
import { get, run } from "@/lib/db";
import { CURRENCIES, num, optInt, optStr, str, today } from "@/lib/utils";

function safeBack(fd: FormData, def: string) {
  const b = str(fd, "back");
  return b.startsWith("/") && !b.startsWith("//") ? b : def;
}
const withMsg = (url: string, k: "ok" | "err", m: string) => `${url}${url.includes("?") ? "&" : "?"}${k}=${encodeURIComponent(m)}`;

function readTx(fd: FormData) {
  const type = str(fd, "type");
  const amount = num(fd, "amount");
  let wallet = optInt(fd, "wallet_id");
  // a currency with no wallet yet: its cash wallet is made now (income and expense only)
  const nc = str(fd, "new_currency");
  if (!wallet && (type === "income" || type === "expense") && CURRENCIES[nc] && amount > 0) {
    wallet = get<{ id: number }>("SELECT id FROM wallets WHERE currency = ? AND active = 1 ORDER BY sort LIMIT 1", nc)?.id ?? null;
    if (!wallet) {
      run("INSERT INTO wallets (name, kind, currency, opening_balance, sort) VALUES (?, 'cash', ?, 0, (SELECT COALESCE(MAX(sort),0)+1 FROM wallets))", `${CURRENCIES[nc].label} نقداً`, nc);
      wallet = get<{ id: number }>("SELECT MAX(id) AS id FROM wallets")!.id;
    }
  }
  const to = optInt(fd, "to_wallet_id");
  const cat = optInt(fd, "category_id");
  if (!["income", "expense", "transfer"].includes(type)) return { error: "نوع غير صالح" };
  if (amount <= 0) return { error: "اكتب المبلغ" };
  if (!wallet) return { error: "اختر المحفظة" };
  if (type === "transfer" && (!to || to === wallet)) return { error: "اختر محفظة مختلفة للتحويل إليها" };
  // between two currencies the amount that arrived is asked for (exchange)
  let toAmount: number | null = null;
  if (type === "transfer") {
    const cur = (id: number) => get<{ c: string }>("SELECT currency AS c FROM wallets WHERE id = ?", id)?.c;
    if (cur(wallet) !== cur(to!)) {
      toAmount = num(fd, "to_amount");
      if (toAmount <= 0) return { error: "اكتب المبلغ الذي وصل إلى المحفظة الأخرى (بعملتها)" };
    }
  }
  return { type, amount, toAmount, wallet, to: type === "transfer" ? to : null, cat: type === "transfer" ? null : cat, date: str(fd, "date") || today(), note: optStr(fd, "note") };
}

export async function addTx(fd: FormData) {
  await requireUser();
  const back = safeBack(fd, "/transactions");
  const t = readTx(fd);
  if ("error" in t) redirect(withMsg(back, "err", t.error!));
  const r = t as Exclude<typeof t, { error: string }>;
  run("INSERT INTO transactions (date, type, amount, to_amount, wallet_id, to_wallet_id, category_id, bill_id, note) VALUES (?,?,?,?,?,?,?,?,?)",
    r.date, r.type, r.amount, r.toAmount, r.wallet, r.to, r.cat, optInt(fd, "bill_id"), r.note);
  redirect(withMsg(back, "ok", r.type === "income" ? "تم تسجيل الدخل" : r.type === "expense" ? "تم تسجيل المصروف" : "تم التحويل"));
}

export async function updateTx(id: number, fd: FormData) {
  await requireUser();
  const t = readTx(fd);
  if ("error" in t) redirect(`/transactions/view?id=${id}&err=${encodeURIComponent(t.error!)}`);
  const r = t as Exclude<typeof t, { error: string }>;
  run("UPDATE transactions SET date = ?, type = ?, amount = ?, to_amount = ?, wallet_id = ?, to_wallet_id = ?, category_id = ?, note = ? WHERE id = ? AND debt_id IS NULL",
    r.date, r.type, r.amount, r.toAmount, r.wallet, r.to, r.cat, r.note, id);
  redirect(withMsg(safeBack(fd, "/transactions"), "ok", "تم حفظ التعديل"));
}

export async function deleteTx(id: number, fd: FormData) {
  await requireUser();
  const t = get<{ debt_id: number | null }>("SELECT debt_id FROM transactions WHERE id = ?", id);
  run("DELETE FROM transactions WHERE id = ?", id);
  redirect(withMsg(t?.debt_id ? `/debts/view?id=${t.debt_id}` : safeBack(fd, "/transactions"), "ok", "تم الحذف"));
}
