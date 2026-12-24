import { all, get, mainCur, walletBalances } from "./db";
import { monthEnd } from "./utils";

export const cats = () => all<{ id: number; name: string; type: string; icon: string | null; budget: number | null; active: number }>("SELECT * FROM categories WHERE active = 1 ORDER BY type, id");
export const activeWallets = () => walletBalances().filter((w) => w.active);

/** Income and expense of a month in one currency (amounts of different currencies are never added). */
export function monthTotals(m: string, cur = mainCur()) {
  return get<{ income: number; expense: number }>(
    `SELECT COALESCE(SUM(CASE WHEN t.type='income' THEN t.amount END),0) AS income, COALESCE(SUM(CASE WHEN t.type='expense' THEN t.amount END),0) AS expense
       FROM transactions t JOIN wallets w ON w.id = t.wallet_id WHERE t.date BETWEEN ? AND ? AND w.currency = ?`, `${m}-01`, monthEnd(m), cur)!;
}
export function spendByCategory(from: string, to: string, type = "expense", cur = mainCur()) {
  return all<{ id: number | null; name: string; icon: string | null; budget: number | null; v: number; n: number }>(
    `SELECT c.id, COALESCE(c.name,'بدون بند') AS name, c.icon, c.budget, SUM(t.amount) AS v, COUNT(*) AS n
       FROM transactions t JOIN wallets w ON w.id = t.wallet_id LEFT JOIN categories c ON c.id = t.category_id
      WHERE t.type = ? AND t.date BETWEEN ? AND ? AND w.currency = ? GROUP BY c.id ORDER BY v DESC`, type, from, to, cur);
}
export function budgets(m: string) {
  return all<{ id: number; name: string; icon: string | null; budget: number; spent: number }>(
    `SELECT c.id, c.name, c.icon, c.budget, COALESCE((SELECT SUM(t.amount) FROM transactions t JOIN wallets w ON w.id = t.wallet_id WHERE t.category_id = c.id AND t.type='expense' AND t.date BETWEEN ? AND ? AND w.currency = ?),0) AS spent
       FROM categories c WHERE c.type = 'expense' AND c.active = 1 AND c.budget > 0 ORDER BY spent / c.budget DESC`, `${m}-01`, monthEnd(m), mainCur());
}
export function billsFor(m: string) {
  return all<{ id: number; name: string; amount: number; day: number; type: string; category_id: number | null; wallet_id: number | null; icon: string | null; paid_id: number | null; cur: string }>(
    `SELECT b.*, c.icon, COALESCE((SELECT currency FROM wallets WHERE id = b.wallet_id), (SELECT value FROM settings WHERE key = 'main_currency'), 'SYP') AS cur, (SELECT id FROM transactions t WHERE t.bill_id = b.id AND t.date BETWEEN ? AND ? LIMIT 1) AS paid_id
       FROM bills b LEFT JOIN categories c ON c.id = b.category_id WHERE b.active = 1 ORDER BY b.day`, `${m}-01`, monthEnd(m));
}
export type TxRow = { id: number; date: string; type: string; amount: number; to_amount: number | null; cur: string; to_cur: string | null; note: string | null; wallet: string | null; to_wallet: string | null; category: string | null; icon: string | null; debt_id: number | null; person: string | null };
export function txList(where: string, ...p: (string | number)[]) {
  return all<TxRow>(
    `SELECT t.id, t.date, t.type, t.amount, t.to_amount, COALESCE(w.currency, d.currency, 'SYP') AS cur, w2.currency AS to_cur, t.note, w.name AS wallet, w2.name AS to_wallet, c.name AS category, c.icon, t.debt_id, d.person
       FROM transactions t LEFT JOIN wallets w ON w.id = t.wallet_id LEFT JOIN wallets w2 ON w2.id = t.to_wallet_id
       LEFT JOIN categories c ON c.id = t.category_id LEFT JOIN debts d ON d.id = t.debt_id
      WHERE ${where} ORDER BY t.date DESC, t.id DESC`, ...p);
}
