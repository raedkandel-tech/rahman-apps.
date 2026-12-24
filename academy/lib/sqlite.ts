// SQLite that runs inside the phone's browser (sql.js / WebAssembly).
// The whole database lives in memory and is saved to IndexedDB after every change,
// so the app works with no computer and no internet. Same API as the desktop version
// (all / get / run / tx), so the rest of the code did not have to change.

/* eslint-disable @typescript-eslint/no-explicit-any */
type Param = string | number | null | bigint | Uint8Array | boolean | undefined;
type SqlDb = any;

let _db: SqlDb | null = null;
let _SQL: any = null;
let _name = "app";
let _schema = "";
let _migrate: (() => void) | undefined;
let _inTx = 0;
let _timer: ReturnType<typeof setTimeout> | null = null;

export function dbReady() { return !!_db; }

/* ---------------- events (used by live sync) ---------------- */
// changed: data was written · reopened: the engine reopened the file (temporary triggers are gone)
// replaced: the whole database was replaced (backup restored or everything erased)
type DbEvent = "changed" | "reopened" | "replaced";
const _listeners = new Set<(e: DbEvent) => void>();
export function onDbEvent(f: (e: DbEvent) => void) { _listeners.add(f); return () => { _listeners.delete(f); }; }
function emit(e: DbEvent) { _listeners.forEach((f) => { try { f(e); } catch (err) { console.error(err); } }); }
export function db(): SqlDb {
  if (!_db) throw new Error("قاعدة البيانات لم تجهز بعد");
  return _db;
}

/* ---------------- IndexedDB (where the file is kept on the phone) ---------------- */
function idb(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open("local-app-db", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("files");
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
async function idbGet(key: string): Promise<Uint8Array | null> {
  const d = await idb();
  return new Promise((res, rej) => {
    const r = d.transaction("files").objectStore("files").get(key);
    r.onsuccess = () => res(r.result ? new Uint8Array(r.result) : null);
    r.onerror = () => rej(r.error);
  });
}
async function idbPut(key: string, val: Uint8Array) {
  const d = await idb();
  return new Promise<void>((res, rej) => {
    const t = d.transaction("files", "readwrite");
    t.objectStore("files").put(val, key);
    t.oncomplete = () => res();
    t.onerror = () => rej(t.error);
  });
}

/* ---------------- loading ---------------- */
function loadScript(src: string) {
  return new Promise<void>((res, rej) => {
    if ((window as any).initSqlJs) return res();
    const s = document.createElement("script");
    s.src = src; s.onload = () => res(); s.onerror = () => rej(new Error("تعذر تحميل محرك قاعدة البيانات"));
    document.head.appendChild(s);
  });
}
async function engine() {
  if (_SQL) return _SQL;
  await loadScript("/sql-wasm.js");
  _SQL = await (window as any).initSqlJs({ locateFile: (f: string) => "/" + f });
  return _SQL;
}

export async function openDb(name: string, schema: string, migrate?: () => void) {
  if (_db) return;
  _name = name; _schema = schema; _migrate = migrate;
  const SQL = await engine();
  const bytes = await idbGet(name);
  _db = bytes ? new SQL.Database(bytes) : new SQL.Database();
  _db.exec(schema);
  _db.exec("PRAGMA foreign_keys = ON");
  migrate?.();
  if (!bytes) await saveNow();
  try { await navigator.storage?.persist?.(); } catch {}
  window.addEventListener("pagehide", () => { void saveNow(); });
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") void saveNow(); });
}

/* ---------------- saving ---------------- */
function dirty() {
  if (_inTx) return;
  emit("changed");
  if (_timer) clearTimeout(_timer);
  _timer = setTimeout(() => { void saveNow(); }, 0);
}
export async function saveNow() {
  if (!_db || _inTx) return;
  if (_timer) { clearTimeout(_timer); _timer = null; }
  const bytes = exportBytes();
  await idbPut(_name, bytes);
}
/** A copy of the database file (for backups). */
export function exportBytes(): Uint8Array {
  const bytes = db().export() as Uint8Array; // export() reopens the db and resets pragmas
  _db.exec("PRAGMA foreign_keys = ON");
  emit("reopened");
  return bytes;
}

/* ---------------- queries (same API as the desktop version) ---------------- */
function norm(p: Param[]) {
  return p.map((v) => (v === undefined ? null : typeof v === "boolean" ? (v ? 1 : 0) : typeof v === "bigint" ? Number(v) : v));
}
export function all<T = Record<string, unknown>>(sql: string, ...p: Param[]): T[] {
  const st = db().prepare(sql);
  try {
    st.bind(norm(p));
    const rows: T[] = [];
    while (st.step()) rows.push(st.getAsObject() as T);
    return rows;
  } finally { st.free(); }
}
export function get<T = Record<string, unknown>>(sql: string, ...p: Param[]): T | undefined {
  return all<T>(sql, ...p)[0];
}
export function run(sql: string, ...p: Param[]) {
  const d = db();
  d.run(sql, norm(p));
  const changes = d.getRowsModified() as number;
  const lastInsertRowid = Number(d.exec("SELECT last_insert_rowid()")[0]?.values[0][0] ?? 0);
  dirty();
  return { changes, lastInsertRowid };
}
export function exec(sql: string) { db().exec(sql); dirty(); }
export function tx<T>(fn: () => T): T {
  const d = db();
  const nested = _inTx > 0; // a transaction inside another one (e.g. a purchase saved during an Excel import) uses a savepoint
  const sp = `tx${_inTx}`;
  d.exec(nested ? `SAVEPOINT ${sp}` : "BEGIN");
  _inTx++;
  try {
    const r = fn();
    _inTx--;
    d.exec(nested ? `RELEASE ${sp}` : "COMMIT");
    if (!nested) dirty();
    return r;
  } catch (e) {
    _inTx--;
    try { d.exec(nested ? `ROLLBACK TO ${sp}; RELEASE ${sp}` : "ROLLBACK"); } catch {}
    throw e;
  }
}

/* ---------------- backup / restore ---------------- */
export function isSqlite(bytes: Uint8Array) {
  const head = "SQLite format 3";
  for (let i = 0; i < head.length; i++) if (bytes[i] !== head.charCodeAt(i)) return false;
  return bytes.length >= 100;
}
/** Replace the whole database with a backup file (also accepts backups made by the computer version). */
export async function restoreBytes(input: Uint8Array, check?: (probe: SqlDb) => boolean) {
  if (!isSqlite(input)) throw new Error("الملف ليس نسخة احتياطية صحيحة");
  const bytes = new Uint8Array(input);
  if (bytes[18] === 2) bytes[18] = 1; // computer backups may be in WAL mode
  if (bytes[19] === 2) bytes[19] = 1;
  const SQL = await engine();
  let probe: SqlDb;
  try {
    probe = new SQL.Database(bytes);
    probe.exec("SELECT count(*) FROM sqlite_master");
  } catch { throw new Error("الملف تالف أو ليس نسخة من هذا البرنامج"); }
  if (check && !check(probe)) { probe.close(); throw new Error("هذه النسخة ليست من هذا البرنامج"); }
  probe.exec(_schema);
  probe.exec("PRAGMA foreign_keys = ON");
  try { _db?.close(); } catch {}
  _db = probe;
  _migrate?.();
  await saveNow();
  emit("replaced");
}
export async function wipeAll() {
  const SQL = await engine();
  try { _db?.close(); } catch {}
  _db = new SQL.Database();
  _db.exec(_schema);
  _db.exec("PRAGMA foreign_keys = ON");
  _migrate?.();
  await saveNow();
  emit("replaced");
}
/** a changed copy of a database file (the open database is not touched) */
export async function transformBytes(bytes: Uint8Array, fn: (copy: SqlDb) => void): Promise<Uint8Array> {
  const SQL = await engine();
  const copy = new SQL.Database(bytes);
  try { fn(copy); return copy.export() as Uint8Array; } finally { copy.close(); }
}

export function hasTable(probe: SqlDb, table: string) {
  const r = probe.exec("SELECT 1 FROM sqlite_master WHERE type='table' AND name='" + table.replace(/'/g, "") + "'");
  return r.length > 0;
}

/* ---------------- sharing files (backup, Excel) ---------------- */
/** Save or share a file: on iPhone opens the share sheet (Save to Files, WhatsApp...), elsewhere downloads it. */
export async function shareFile(bytes: Uint8Array | ArrayBuffer, filename: string, mime: string) {
  const blob = new Blob([bytes as BlobPart], { type: mime });
  const file = new File([blob], filename, { type: mime });
  const nav = navigator as Navigator & { canShare?: (d: unknown) => boolean };
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  if (ios && nav.share && nav.canShare?.({ files: [file] })) {
    try { await nav.share({ files: [file], title: filename }); return; }
    catch (e) { if ((e as Error).name === "AbortError") return; }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
