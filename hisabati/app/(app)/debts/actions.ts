import { redirect } from "@/lib/nav";
import { requireUser } from "@/lib/auth";
import { get, run, tx } from "@/lib/db";
import { curOk, num, optInt, optStr, str, today } from "@/lib/utils";

export async function addDebt(fd: FormData) {
  await requireUser();
  const person = str(fd, "person"), amount = num(fd, "amount");
  const dir = str(fd, "direction") === "borrowed" ? "borrowed" : "lent";
  if (!person || amount <= 0) redirect("/debts?err=" + encodeURIComponent("اكتب الاسم والمبلغ"));
  const date = str(fd, "date") || today();
  const wallet = optInt(fd, "wallet_id");
  // a debt is in the currency of the wallet the money came from (or the chosen one for an old debt)
  const cur = wallet ? get<{ c: string }>("SELECT currency AS c FROM wallets WHERE id = ?", wallet)?.c : curOk(str(fd, "currency"));
  const id = tx(() => {
    const id = Number(run("INSERT INTO debts (person, phone, direction, date, due_date, note, currency) VALUES (?,?,?,?,?,?,?)", person, optStr(fd, "phone"), dir, date, optStr(fd, "due_date"), optStr(fd, "note"), curOk(cur)).lastInsertRowid);
    run("INSERT INTO transactions (date, type, amount, wallet_id, debt_id, note) VALUES (?,?,?,?,?,?)", date, dir === "lent" ? "debt_out" : "debt_in", amount, wallet, id, optStr(fd, "note"));
    return id;
  });
  redirect(`/debts/view?id=${id}&ok=` + encodeURIComponent("تم تسجيل الدين"));
}
/** kind=pay: repayment (reduces debt) — kind=more: additional amount on the same debt */
export async function debtMove(id: number, fd: FormData) {
  await requireUser();
  const d = get<{ direction: string; currency: string }>("SELECT direction, currency FROM debts WHERE id = ?", id);
  const amount = num(fd, "amount");
  if (!d || amount <= 0) redirect(`/debts/view?id=${id}&err=` + encodeURIComponent("اكتب المبلغ"));
  const w = optInt(fd, "wallet_id");
  if (w && get<{ c: string }>("SELECT currency AS c FROM wallets WHERE id = ?", w)?.c !== d!.currency)
    redirect(`/debts/view?id=${id}&err=` + encodeURIComponent("اختر محفظة بعملة الدين نفسها (أو صرّف أولاً بتحويل)"));
  const more = str(fd, "kind") === "more";
  const out = (d!.direction === "lent") === more; // lent+more or borrowed+pay => money leaves
  run("INSERT INTO transactions (date, type, amount, wallet_id, debt_id, note) VALUES (?,?,?,?,?,?)",
    str(fd, "date") || today(), out ? "debt_out" : "debt_in", amount, optInt(fd, "wallet_id"), id, optStr(fd, "note") ?? (more ? "مبلغ إضافي" : "تسديد"));
  // auto-close when fully settled
  const r = get<{ a: number; b: number }>(`SELECT COALESCE(SUM(CASE WHEN type='debt_out' THEN amount END),0) AS a, COALESCE(SUM(CASE WHEN type='debt_in' THEN amount END),0) AS b FROM transactions WHERE debt_id = ?`, id)!;
  run("UPDATE debts SET closed = ? WHERE id = ?", Math.abs(r.a - r.b) < 0.01 ? 1 : 0, id);
  redirect(`/debts/view?id=${id}&ok=` + encodeURIComponent(more ? "تمت إضافة المبلغ" : "تم تسجيل التسديد"));
}
export async function updateDebt(id: number, fd: FormData) {
  await requireUser();
  run("UPDATE debts SET person = ?, phone = ?, due_date = ?, note = ?, closed = ? WHERE id = ?", str(fd, "person"), optStr(fd, "phone"), optStr(fd, "due_date"), optStr(fd, "note"), fd.get("closed") ? 1 : 0, id);
  redirect(`/debts/view?id=${id}&ok=` + encodeURIComponent("تم الحفظ"));
}
export async function deleteDebt(id: number) {
  await requireUser();
  run("DELETE FROM debts WHERE id = ?", id);
  redirect("/debts?ok=" + encodeURIComponent("تم حذف الدين وحركاته"));
}
