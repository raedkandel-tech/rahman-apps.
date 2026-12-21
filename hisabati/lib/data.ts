import { all, get, walletBalances } from "./db";
import { monthEnd } from "./utils";

export const cats = () => all<{ id: number; name: string; type: string; icon: string | null; budget: number | null; active: number }>("SELECT * FROM categories WHERE active = 1 ORDER BY type, id");
export const activeWallets = () => walletBalances().filter((w) => w.active);

export function monthTotals(m: string) {
  return get<{ income: number; expense: number }>(
    `SELECT COALESCE(SUM(CASE WHEN type='income' THEN amount END),0) AS income, COALESCE(SUM(CASE WHEN type='expense' THEN amount END),0) AS expense
       FROM transactions WHERE date BETWEEN ? AND ?`, `${m}-01`, monthEnd(m))!;
}
export function spendByCategory(from: string, to: string, type = "expense") {
  return all<{ id: number | null; name: string; icon: string | null; budget: number | null; v: number; n: number }>(
    `SELECT c.id, COALESCE(c.name,'بدون بند') AS name, c.icon, c.budget, SUM(t.amount) AS v, COUNT(*) AS n
       FROM transactions t LEFT JOIN categories c ON c.id = t.category_id WHERE t.type = ? AND t.date BETWEEN ? AND ? GROUP BY c.id ORDER BY v DESC`, type, from, to);
}
export function budgets(m: string) {
  return all<{ id: number; name: string; icon: string | null; budget: number; spent: number }>(
    `SELECT c.id, c.name, c.icon, c.budget, COALESCE((SELECT SUM(amount) FROM transactions t WHERE t.category_id = c.id AND t.type='expense' AND t.date BETWEEN ? AND ?),0) AS spent
       FROM categories c WHERE c.type = 'expense' AND c.active = 1 AND c.budget > 0 ORDER BY spent / c.budget DESC`, `${m}-01`, monthEnd(m));
}
export function billsFor(m: string) {
  return all<{ id: number; name: string; amount: number; day: number; type: string; category_id: number | null; wallet_id: number | null; icon: string | null; paid_id: number | null }>(
    `SELECT b.*, c.icon, (SELECT id FROM transactions t WHERE t.bill_id = b.id AND t.date BETWEEN ? AND ? LIMIT 1) AS paid_id
       FROM bills b LEFT JOIN categories c ON c.id = b.category_id WHERE b.active = 1 ORDER BY b.day`, `${m}-01`, monthEnd(m));
}
export type TxRow = { id: number; date: string; type: string; amount: number; note: string | null; wallet: string | null; to_wallet: string | null; category: string | null; icon: string | null; debt_id: number | null; person: string | null };
export function txList(where: string, ...p: (string | number)[]) {
  return all<TxRow>(
    `SELECT t.id, t.date, t.type, t.amount, t.note, w.name AS wallet, w2.name AS to_wallet, c.name AS category, c.icon, t.debt_id, d.person
       FROM transactions t LEFT JOIN wallets w ON w.id = t.wallet_id LEFT JOIN wallets w2 ON w2.id = t.to_wallet_id
       LEFT JOIN categories c ON c.id = t.category_id LEFT JOIN debts d ON d.id = t.debt_id
      WHERE ${where} ORDER BY t.date DESC, t.id DESC`, ...p);
}
