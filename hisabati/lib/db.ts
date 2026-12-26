import { all, get, run, tx, openDb } from "./sqlite";
import { CURRENCIES, curOk } from "./utils";
export { all, get, run, tx };

export const DB_NAME = "hisabati";
export const SCHEMA = `
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT);
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, username TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')));
CREATE TABLE IF NOT EXISTS sessions (id TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires_at TEXT NOT NULL);

-- where the money is: cash at home, bank, Sham Cash, ...
CREATE TABLE IF NOT EXISTS wallets (
  id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, kind TEXT NOT NULL DEFAULT 'cash',
  opening_balance REAL NOT NULL DEFAULT 0, color TEXT, active INTEGER NOT NULL DEFAULT 1, sort INTEGER NOT NULL DEFAULT 0);

CREATE TABLE IF NOT EXISTS categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, type TEXT NOT NULL,   -- income | expense
  icon TEXT, budget REAL, active INTEGER NOT NULL DEFAULT 1, UNIQUE (name, type));

CREATE TABLE IF NOT EXISTS debts (
  id INTEGER PRIMARY KEY AUTOINCREMENT, person TEXT NOT NULL, phone TEXT,
  direction TEXT NOT NULL,             -- lent (لي عند غيري) | borrowed (علي لغيري)
  date TEXT NOT NULL, due_date TEXT, note TEXT, closed INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')));

CREATE TABLE IF NOT EXISTS goals (
  id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, icon TEXT, target REAL NOT NULL, target_date TEXT,
  done INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')));
CREATE TABLE IF NOT EXISTS goal_moves (
  id INTEGER PRIMARY KEY AUTOINCREMENT, goal_id INTEGER NOT NULL REFERENCES goals(id) ON DELETE CASCADE,
  date TEXT NOT NULL, amount REAL NOT NULL, note TEXT);

-- fixed monthly commitments: rent, internet, school fees...
CREATE TABLE IF NOT EXISTS bills (
  id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, amount REAL NOT NULL, day INTEGER NOT NULL DEFAULT 1,
  category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL, wallet_id INTEGER REFERENCES wallets(id) ON DELETE SET NULL,
  type TEXT NOT NULL DEFAULT 'expense', active INTEGER NOT NULL DEFAULT 1);

/* type: income | expense | transfer | debt_out (money leaves wallet for a debt) | debt_in (money enters wallet from a debt) */
CREATE TABLE IF NOT EXISTS transactions (
  id INTEGER PRIMARY KEY AUTOINCREMENT, date TEXT NOT NULL, type TEXT NOT NULL, amount REAL NOT NULL,
  wallet_id INTEGER REFERENCES wallets(id) ON DELETE SET NULL, to_wallet_id INTEGER REFERENCES wallets(id) ON DELETE SET NULL,
  category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL, debt_id INTEGER REFERENCES debts(id) ON DELETE CASCADE,
  bill_id INTEGER REFERENCES bills(id) ON DELETE SET NULL, note TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')));
CREATE INDEX IF NOT EXISTS idx_tx_date ON transactions(date);
-- quick look-ups however many years of movements there are (balances, reports, debts, budgets, bills)
CREATE INDEX IF NOT EXISTS idx_tx_wallet ON transactions(wallet_id, date);
CREATE INDEX IF NOT EXISTS idx_tx_to_wallet ON transactions(to_wallet_id);
CREATE INDEX IF NOT EXISTS idx_tx_category ON transactions(category_id, date);
CREATE INDEX IF NOT EXISTS idx_tx_type ON transactions(type, date);
CREATE INDEX IF NOT EXISTS idx_tx_debt ON transactions(debt_id);
CREATE INDEX IF NOT EXISTS idx_tx_bill ON transactions(bill_id, date);
CREATE INDEX IF NOT EXISTS idx_goal_moves ON goal_moves(goal_id);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
`;
/** Columns added after the first version (old phones and backups get them on open). */
function migrate() {
  const cols = (t: string) => all<{ name: string }>(`PRAGMA table_info(${t})`).map((c) => c.name);
  if (!cols("wallets").includes("currency")) {
    // the old single currency becomes the currency of every existing wallet
    const old = get<{ value: string }>("SELECT value FROM settings WHERE key = 'currency_symbol'")?.value ?? "";
    const cur = /\$|دولار|usd/i.test(old) ? "USD" : "SYP";
    run("ALTER TABLE wallets ADD COLUMN currency TEXT NOT NULL DEFAULT 'SYP'");
    run("UPDATE wallets SET currency = ?", cur);
    run("INSERT OR IGNORE INTO settings (key, value) VALUES ('main_currency', ?)", cur);
  }
  if (!cols("debts").includes("currency")) {
    run("ALTER TABLE debts ADD COLUMN currency TEXT NOT NULL DEFAULT 'SYP'");
    run("UPDATE debts SET currency = (SELECT value FROM settings WHERE key = 'main_currency') WHERE EXISTS (SELECT 1 FROM settings WHERE key = 'main_currency')");
  }
  // a transfer between two currencies: how much arrived in the other wallet
  if (!cols("transactions").includes("to_amount")) run("ALTER TABLE transactions ADD COLUMN to_amount REAL");
  // only lira, dollar and gold (grams) are kept
  run("UPDATE wallets SET currency = 'SYP' WHERE currency NOT IN ('SYP','USD','GOLD')");
  run("UPDATE debts SET currency = 'SYP' WHERE currency NOT IN ('SYP','USD','GOLD')");
}
export const openAppDb = () => openDb(DB_NAME, SCHEMA, migrate);
type Param = string | number | null;

export function setting(key: string, def = ""): string {
  return get<{ value: string }>("SELECT value FROM settings WHERE key = ?", key)?.value ?? def;
}
export function setSetting(key: string, value: string) {
  run("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", key, value);
}
/** The main currency (budgets, goals and bills are kept in it). */
export function mainCur() {
  return curOk(setting("main_currency", "SYP"));
}
export function currency() {
  const c = CURRENCIES[mainCur()];
  return { symbol: c.symbol, decimals: c.dec, code: mainCur() };
}
/** Currencies of the active wallets: the main one first, gold last. */
export function usedCurs(): string[] {
  const m = mainCur();
  const list = all<{ c: string }>("SELECT DISTINCT currency AS c FROM wallets WHERE active = 1").map((r) => curOk(r.c));
  const out = [m, ...["USD", "SYP"].filter((c) => c !== m && list.includes(c))];
  if (list.includes("GOLD")) out.push("GOLD");
  return out;
}
/** Price of one gram of gold in dollars (typed by the user), 0 when unknown. */
export const goldPrice = () => Number(setting("gold_price_usd", "0")) || 0;

/** Signed effect of every transaction on each wallet. */
const EFFECTS = `
  SELECT wallet_id AS w, CASE WHEN type IN ('income','debt_in') THEN amount ELSE -amount END AS v, date FROM transactions WHERE wallet_id IS NOT NULL
  UNION ALL SELECT to_wallet_id, COALESCE(to_amount, amount), date FROM transactions WHERE type = 'transfer' AND to_wallet_id IS NOT NULL`;
export function walletBalances(upTo?: string) {
  return all<{ id: number; name: string; kind: string; currency: string; color: string | null; active: number; opening_balance: number; balance: number }>(
    `SELECT w.*, w.opening_balance + COALESCE((SELECT SUM(v) FROM (${EFFECTS}) e WHERE e.w = w.id ${upTo ? "AND e.date <= ?" : ""}),0) AS balance
       FROM wallets w ORDER BY w.active DESC, w.sort, w.id`, ...(upTo ? [upTo] : []));
}

export type DebtRow = { id: number; person: string; phone: string | null; currency: string; direction: "lent" | "borrowed"; date: string; due_date: string | null; note: string | null; closed: number; total: number; paid: number; remaining: number };
export function debts(where = "1=1", ...p: Param[]) {
  return all<DebtRow>(
    `SELECT d.*,
       COALESCE((SELECT SUM(amount) FROM transactions t WHERE t.debt_id = d.id AND t.type = CASE d.direction WHEN 'lent' THEN 'debt_out' ELSE 'debt_in' END),0) AS total,
       COALESCE((SELECT SUM(amount) FROM transactions t WHERE t.debt_id = d.id AND t.type = CASE d.direction WHEN 'lent' THEN 'debt_in' ELSE 'debt_out' END),0) AS paid,
       0 AS remaining
     FROM debts d WHERE ${where} ORDER BY d.closed, d.date DESC`, ...p).map((d) => ({ ...d, remaining: d.total - d.paid }));
}
