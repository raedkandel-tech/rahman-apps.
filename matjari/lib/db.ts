import { all, get, run, tx, openDb } from "./sqlite";
export { all, get, run, tx };

export const DB_NAME = "matjari";
export const SCHEMA = `
CREATE TABLE IF NOT EXISTS app_settings (key TEXT PRIMARY KEY, value TEXT);

CREATE TABLE IF NOT EXISTS stores (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  activity TEXT,
  phone TEXT,
  address TEXT,
  currency_symbol TEXT NOT NULL DEFAULT 'ل.س',
  decimals INTEGER NOT NULL DEFAULT 0,
  low_stock_default INTEGER NOT NULL DEFAULT 2,
  receipt_footer TEXT,
  allow_negative_stock INTEGER NOT NULL DEFAULT 0,
  wa_debt_template TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  store_id INTEGER NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'cashier',          -- owner | accountant | cashier
  active INTEGER NOT NULL DEFAULT 1,
  last_login TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS counters (
  store_id INTEGER NOT NULL,
  key TEXT NOT NULL,
  value INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (store_id, key)
);

CREATE TABLE IF NOT EXISTS categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  store_id INTEGER NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  UNIQUE (store_id, name)
);

CREATE TABLE IF NOT EXISTS products (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  store_id INTEGER NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
  brand TEXT,
  min_qty INTEGER,                                -- null = store default
  active INTEGER NOT NULL DEFAULT 1,
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);
CREATE INDEX IF NOT EXISTS idx_products_store ON products(store_id);

-- one row per size/colour combination
CREATE TABLE IF NOT EXISTS variants (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  store_id INTEGER NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  size TEXT,
  color TEXT,
  barcode TEXT NOT NULL,
  price REAL NOT NULL DEFAULT 0,                  -- selling price
  cost REAL NOT NULL DEFAULT 0,                   -- average purchase cost
  qty REAL NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  UNIQUE (store_id, barcode)
);
CREATE INDEX IF NOT EXISTS idx_variants_product ON variants(product_id);

CREATE TABLE IF NOT EXISTS stock_moves (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  store_id INTEGER NOT NULL,
  variant_id INTEGER NOT NULL REFERENCES variants(id) ON DELETE CASCADE,
  change REAL NOT NULL,
  reason TEXT NOT NULL,                           -- opening | sale | return | purchase | adjust | purchase_return
  ref_id INTEGER,
  note TEXT,
  user_id INTEGER,
  date TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);
CREATE INDEX IF NOT EXISTS idx_moves_variant ON stock_moves(variant_id);

CREATE TABLE IF NOT EXISTS customers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  store_id INTEGER NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  phone TEXT,
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);

CREATE TABLE IF NOT EXISTS suppliers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  store_id INTEGER NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  phone TEXT,
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);

-- account ledgers: debit = they owe more, credit = they owe less
CREATE TABLE IF NOT EXISTS customer_entries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  store_id INTEGER NOT NULL,
  customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  date TEXT NOT NULL,
  kind TEXT NOT NULL,                             -- opening | sale | payment | return | adjust
  debit REAL NOT NULL DEFAULT 0,
  credit REAL NOT NULL DEFAULT 0,
  ref_id INTEGER,
  note TEXT,
  user_id INTEGER
);
CREATE INDEX IF NOT EXISTS idx_cust_entries ON customer_entries(customer_id);

-- supplier ledger: credit = we owe them more, debit = we paid them
CREATE TABLE IF NOT EXISTS supplier_entries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  store_id INTEGER NOT NULL,
  supplier_id INTEGER NOT NULL REFERENCES suppliers(id) ON DELETE CASCADE,
  date TEXT NOT NULL,
  kind TEXT NOT NULL,                             -- opening | purchase | payment | adjust
  debit REAL NOT NULL DEFAULT 0,
  credit REAL NOT NULL DEFAULT 0,
  ref_id INTEGER,
  note TEXT,
  user_id INTEGER
);
CREATE INDEX IF NOT EXISTS idx_supp_entries ON supplier_entries(supplier_id);

CREATE TABLE IF NOT EXISTS shifts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  store_id INTEGER NOT NULL,
  user_id INTEGER NOT NULL REFERENCES users(id),
  opened_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
  opening_cash REAL NOT NULL DEFAULT 0,
  closed_at TEXT,
  expected_cash REAL,
  counted_cash REAL,
  notes TEXT
);

-- every movement of cash in/out of the drawer
CREATE TABLE IF NOT EXISTS cash_moves (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  store_id INTEGER NOT NULL,
  shift_id INTEGER REFERENCES shifts(id) ON DELETE SET NULL,
  date TEXT NOT NULL DEFAULT (datetime('now','localtime')),
  kind TEXT NOT NULL,                             -- sale | refund | collection | expense | supplier_payment | deposit | withdrawal
  amount REAL NOT NULL,                           -- signed
  ref_id INTEGER,
  note TEXT,
  user_id INTEGER
);

CREATE TABLE IF NOT EXISTS sales (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  store_id INTEGER NOT NULL,
  number TEXT NOT NULL,
  date TEXT NOT NULL DEFAULT (datetime('now','localtime')),
  customer_id INTEGER REFERENCES customers(id) ON DELETE SET NULL,
  user_id INTEGER REFERENCES users(id),
  shift_id INTEGER REFERENCES shifts(id),
  subtotal REAL NOT NULL,
  discount REAL NOT NULL DEFAULT 0,
  total REAL NOT NULL,
  cost_total REAL NOT NULL DEFAULT 0,
  paid_cash REAL NOT NULL DEFAULT 0,
  paid_other REAL NOT NULL DEFAULT 0,             -- card / Sham Cash / transfer
  on_account REAL NOT NULL DEFAULT 0,             -- added to customer debt
  exchange_credit REAL NOT NULL DEFAULT 0,        -- value of returned goods used as payment
  exchange_return_id INTEGER,
  change_given REAL NOT NULL DEFAULT 0,
  notes TEXT,
  UNIQUE (store_id, number)
);
CREATE INDEX IF NOT EXISTS idx_sales_date ON sales(store_id, date);

CREATE TABLE IF NOT EXISTS sale_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sale_id INTEGER NOT NULL REFERENCES sales(id) ON DELETE CASCADE,
  variant_id INTEGER REFERENCES variants(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  size TEXT,
  color TEXT,
  qty REAL NOT NULL,
  price REAL NOT NULL,
  cost REAL NOT NULL DEFAULT 0,
  total REAL NOT NULL,
  returned_qty REAL NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS returns (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  store_id INTEGER NOT NULL,
  number TEXT NOT NULL,
  sale_id INTEGER NOT NULL REFERENCES sales(id) ON DELETE CASCADE,
  date TEXT NOT NULL DEFAULT (datetime('now','localtime')),
  user_id INTEGER,
  shift_id INTEGER,
  total REAL NOT NULL,
  cost_total REAL NOT NULL DEFAULT 0,
  refund_method TEXT NOT NULL,                    -- cash | account | exchange
  used_in_sale_id INTEGER,                        -- for exchange credits
  notes TEXT
);
CREATE TABLE IF NOT EXISTS return_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  return_id INTEGER NOT NULL REFERENCES returns(id) ON DELETE CASCADE,
  sale_item_id INTEGER NOT NULL REFERENCES sale_items(id) ON DELETE CASCADE,
  variant_id INTEGER,
  qty REAL NOT NULL,
  price REAL NOT NULL,
  cost REAL NOT NULL
);

CREATE TABLE IF NOT EXISTS purchases (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  store_id INTEGER NOT NULL,
  number TEXT NOT NULL,
  supplier_id INTEGER REFERENCES suppliers(id) ON DELETE SET NULL,
  supplier_invoice TEXT,
  date TEXT NOT NULL,
  total REAL NOT NULL,
  paid REAL NOT NULL DEFAULT 0,
  paid_from_drawer INTEGER NOT NULL DEFAULT 0,
  user_id INTEGER,
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);
CREATE TABLE IF NOT EXISTS purchase_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  purchase_id INTEGER NOT NULL REFERENCES purchases(id) ON DELETE CASCADE,
  variant_id INTEGER REFERENCES variants(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  qty REAL NOT NULL,
  cost REAL NOT NULL,
  total REAL NOT NULL
);

CREATE TABLE IF NOT EXISTS expenses (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  store_id INTEGER NOT NULL,
  category TEXT NOT NULL,
  description TEXT,
  amount REAL NOT NULL,
  date TEXT NOT NULL,
  from_drawer INTEGER NOT NULL DEFAULT 0,
  user_id INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);

CREATE TABLE IF NOT EXISTS activity_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  store_id INTEGER,
  user_id INTEGER,
  action TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);
`;
export const openAppDb = () => openDb(DB_NAME, SCHEMA);

export function nextNo(storeId: number, key: string, prefix: string, width = 6): string {
  run("INSERT INTO counters (store_id, key, value) VALUES (?, ?, 0) ON CONFLICT DO NOTHING", storeId, key);
  run("UPDATE counters SET value = value + 1 WHERE store_id = ? AND key = ?", storeId, key);
  const v = get<{ value: number }>("SELECT value FROM counters WHERE store_id = ? AND key = ?", storeId, key)!.value;
  return `${prefix}-${String(v).padStart(width, "0")}`;
}

/** Unique barcode for a new variant (Code128-friendly digits). */
export function newBarcode(storeId: number): string {
  for (;;) {
    const n = nextNo(storeId, "barcode", "", 7).slice(1);
    const code = `2${String(storeId).padStart(2, "0")}${n}`;
    if (!get("SELECT 1 FROM variants WHERE store_id = ? AND barcode = ?", storeId, code)) return code;
  }
}

export type Store = {
  id: number;
  name: string;
  activity: string | null;
  phone: string | null;
  address: string | null;
  currency_symbol: string;
  decimals: number;
  low_stock_default: number;
  receipt_footer: string | null;
  allow_negative_stock: number;
  wa_debt_template: string | null;
};
export function getStore(id: number): Store {
  return get<Store>("SELECT * FROM stores WHERE id = ?", id)!;
}

export function logActivity(storeId: number, userId: number | null, action: string) {
  run("INSERT INTO activity_log (store_id, user_id, action) VALUES (?, ?, ?)", storeId, userId, action);
}

export function moveStock(storeId: number, variantId: number, change: number, reason: string, refId: number | null, userId: number | null, note?: string) {
  run("UPDATE variants SET qty = qty + ? WHERE id = ? AND store_id = ?", change, variantId, storeId);
  run(
    "INSERT INTO stock_moves (store_id, variant_id, change, reason, ref_id, note, user_id) VALUES (?,?,?,?,?,?,?)",
    storeId, variantId, change, reason, refId, note ?? null, userId,
  );
}

export function customerBalance(customerId: number): number {
  return get<{ b: number }>("SELECT COALESCE(SUM(debit - credit),0) AS b FROM customer_entries WHERE customer_id = ?", customerId)!.b;
}
export function supplierBalance(supplierId: number): number {
  return get<{ b: number }>("SELECT COALESCE(SUM(credit - debit),0) AS b FROM supplier_entries WHERE supplier_id = ?", supplierId)!.b;
}
