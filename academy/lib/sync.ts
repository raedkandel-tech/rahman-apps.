// Live sync between devices (phone ↔ computer) through the app's own Netlify site.
//
// How it works
// - Every change to a table is recorded by a trigger into _sync_out (one row per changed record).
// - Changes are sent, encrypted with the sync code (AES-GCM; the server never sees the data), as one
//   numbered "entry" to /api/sync. The server only keeps the numbered list; entries are never changed.
// - Each device reads the entries it has not seen yet and applies them record by record.
// - A record the other device also changed and that this device has not sent yet keeps this device's
//   version (it is sent next and wins everywhere), so all devices end up with the same data.
// - If two devices made a new record with the same number while offline, this device's record gets
//   a new number (and everything pointing to it is updated) before the other one is added.
// - A full copy (snapshot) is stored now and then, so a new device does not replay the whole history.
//
// This file is the same in all the apps; only the app name passed to startSync() differs.

/* eslint-disable @typescript-eslint/no-explicit-any */
import { db, onDbEvent, saveNow, restoreBytes, exportBytes, transformBytes } from "./sqlite";

const API = "/api/sync";
const SKIP = new Set(["sessions", "sqlite_sequence", "_sync_out", "_sync_meta"]);
const SNAP_EVERY = 300; // entries between snapshots

export type SyncStatus = {
  on: boolean;
  state: "off" | "syncing" | "ok" | "offline" | "error";
  last: number; // time of the last successful contact
  pending: number; // local changes not yet sent
  error?: string;
  version: number; // goes up whenever data from another device was applied
};
let status: SyncStatus = { on: false, state: "off", last: 0, pending: 0, version: 0 };
const subs = new Set<() => void>();
const set = (p: Partial<SyncStatus>) => {
  status = { ...status, ...p };
  subs.forEach((f) => f());
};
export const syncStatus = () => status;
export const subscribeSync = (f: () => void) => {
  subs.add(f);
  return () => {
    subs.delete(f);
  };
};

let APP = "app";
let keyP: Promise<{ key: CryptoKey; space: string }> | null = null;

/* ---------------- the sync code ---------------- */
const LS = () => `rsync:${APP}`;
export function syncCode(): string | null {
  try {
    return localStorage.getItem(LS());
  } catch {
    return null;
  }
}
const normCode = (c: string) => c.toUpperCase().replace(/[^A-Z0-9]/g, "");
export const prettyCode = (c: string) => normCode(c).replace(/(.{4})(?=.)/g, "$1-");
function newCode() {
  const A = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O, 1/I
  const r = crypto.getRandomValues(new Uint8Array(16));
  return [...r].map((x) => A[x % 32]).join("");
}
async function deriveKeys(code: string) {
  const enc = new TextEncoder();
  const c = normCode(code);
  const raw = await crypto.subtle.importKey("raw", enc.encode(c), "PBKDF2", false, ["deriveKey"]);
  const key = await crypto.subtle.deriveKey(
    { name: "PBKDF2", salt: enc.encode(`rahman-sync/${APP}`), iterations: 150000, hash: "SHA-256" },
    raw,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
  const h = new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(`space/${APP}/${c}`)));
  const space = [...h.slice(0, 16)].map((b) => b.toString(16).padStart(2, "0")).join("");
  return { key, space };
}

/* ---------------- encryption + compression ---------------- */
async function pipe(data: Uint8Array, t: CompressionStream | DecompressionStream) {
  const s = new Blob([data as BlobPart]).stream().pipeThrough(t);
  return new Uint8Array(await new Response(s).arrayBuffer());
}
async function seal(data: Uint8Array): Promise<Uint8Array> {
  const { key } = await keyP!;
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, await pipe(data, new CompressionStream("gzip"))));
  const out = new Uint8Array(12 + ct.length);
  out.set(iv);
  out.set(ct, 12);
  return out;
}
async function open(data: Uint8Array): Promise<Uint8Array> {
  const { key } = await keyP!;
  const pt = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: data.slice(0, 12) }, key, data.slice(12)));
  return pipe(pt, new DecompressionStream("gzip"));
}
const b64d = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
function b64e(u: Uint8Array) {
  let s = "";
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(s);
}

/* ---------------- a private part (e.g. the money) that only some devices receive ---------------- */
// Off unless the app turns it on. Each entry is then sent in two sealed parts: d without the private
// tables/columns, and f with them; the server gives f (and the full copies) only to allowed accounts.
export type SyncSplit = { tables: string[]; cols: Record<string, string[]>; full: boolean };
let split: SyncSplit | null = null;
let onSplitChange: ((full: boolean) => void) | undefined;
export function setSyncSplit(s: SyncSplit | null, onChange?: (full: boolean) => void) { split = s; onSplitChange = onChange; }
function splitChanges(ch: Change[]): [Change[], Change[]] {
  if (!split) return [ch, []];
  const sp = split;
  const main: Change[] = [];
  const priv: Change[] = [];
  for (const c of ch) {
    const [tbl, k, row] = c;
    if (sp.tables.includes(tbl)) { if (sp.full) priv.push(c); continue; }
    const hide = sp.cols[tbl];
    if (row && hide?.length) {
      const r = { ...row };
      for (const col of hide) delete r[col];
      main.push([tbl, k, r]);
      if (sp.full) priv.push(c);
    } else main.push(c);
  }
  return [main, priv];
}
/** a copy of the database without the private part */
function stripPrivate(copy: any) {
  const sp = split!;
  copy.exec("PRAGMA foreign_keys = OFF");
  for (const t of [...sp.tables, "_sync_out"]) { try { copy.exec(`DELETE FROM ${q(t)}`); } catch {} }
  for (const [t, cols] of Object.entries(sp.cols)) {
    for (const c of cols) {
      const info = copy.exec(`SELECT dflt_value FROM pragma_table_info(${"'" + t.replace(/'/g, "") + "'"}) WHERE name = '${c.replace(/'/g, "")}'`)[0]?.values?.[0];
      if (!info) continue;
      try { copy.exec(`UPDATE ${q(t)} SET ${q(c)} = ${info[0] ?? "NULL"}`); } catch {}
    }
  }
  copy.exec("PRAGMA foreign_keys = ON");
  copy.exec("VACUUM"); // so nothing deleted is left inside the file
}

/* ---------------- tables, keys and triggers ---------------- */
type TableInfo = { name: string; cols: string[]; pk: string[]; intPk: boolean };
const q = (s: string) => `"${s.replace(/"/g, '""')}"`;
function rows(sql: string, p: any[] = []): any[] {
  const st = db().prepare(sql);
  try {
    st.bind(p);
    const r: any[] = [];
    while (st.step()) r.push(st.getAsObject());
    return r;
  } finally {
    st.free();
  }
}
function tables(): TableInfo[] {
  return rows("SELECT name FROM main.sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'")
    .map((r) => r.name as string)
    .filter((n) => !SKIP.has(n))
    .map((name) => {
      const info = rows(`PRAGMA main.table_info(${q(name)})`);
      const pk = info.filter((c) => c.pk > 0).sort((a, b) => a.pk - b.pk).map((c) => c.name as string);
      const intPk = pk.length === 1 && /INT/i.test(info.find((c) => c.name === pk[0])?.type ?? "");
      return { name, cols: info.map((c) => c.name as string), pk, intPk };
    })
    .filter((t) => t.pk.length > 0);
}
let TB: TableInfo[] = [];
let TBM = new Map<string, TableInfo>();

function ensureTables() {
  db().exec(`CREATE TABLE IF NOT EXISTS main._sync_out (seq INTEGER PRIMARY KEY AUTOINCREMENT, tbl TEXT NOT NULL, pk TEXT NOT NULL, op TEXT NOT NULL, row TEXT);
             CREATE TABLE IF NOT EXISTS main._sync_meta (k TEXT PRIMARY KEY, v TEXT)`);
}
const meta = (k: string) => rows("SELECT v FROM main._sync_meta WHERE k = ?", [k])[0]?.v as string | undefined;
const setMeta = (k: string, v: string | number) => db().run("INSERT INTO main._sync_meta (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v", [k, String(v)]);

function dropTriggers() {
  for (const r of rows("SELECT name FROM temp.sqlite_master WHERE type='trigger' AND name LIKE '_sync_%'")) db().exec(`DROP TRIGGER IF EXISTS temp.${q(r.name)}`);
}
/** temporary triggers: they are not saved in the file (backups stay clean) and are added again after each save */
function installTriggers() {
  if (!status.on) return;
  dropTriggers();
  TB = tables();
  TBM = new Map(TB.map((t) => [t.name, t]));
  for (const t of TB) {
    const key = (p: string) => `json_array(${t.pk.map((c) => `${p}.${q(c)}`).join(",")})`;
    const obj = (p: string) => `json_object(${t.cols.map((c) => `'${c.replace(/'/g, "''")}', ${p}.${q(c)}`).join(",")})`;
    const T = q(t.name);
    const add = (op: string, p: string, row: string) => `INSERT INTO _sync_out (tbl, pk, op, row) VALUES ('${t.name}', ${key(p)}, '${op}', ${row});`;
    db().exec(`
      CREATE TEMP TRIGGER ${q(`_sync_i_${t.name}`)} AFTER INSERT ON main.${T} BEGIN ${add("i", "NEW", obj("NEW"))} END;
      CREATE TEMP TRIGGER ${q(`_sync_u_${t.name}`)} AFTER UPDATE ON main.${T} BEGIN
        INSERT INTO _sync_out (tbl, pk, op, row) SELECT '${t.name}', ${key("OLD")}, 'd', NULL WHERE ${key("OLD")} IS NOT ${key("NEW")};
        ${add("u", "NEW", obj("NEW"))} END;
      CREATE TEMP TRIGGER ${q(`_sync_d_${t.name}`)} AFTER DELETE ON main.${T} BEGIN ${add("d", "OLD", "NULL")} END;`);
  }
}
const pendingCount = () => (status.on ? (rows("SELECT count(*) AS n FROM main._sync_out")[0]?.n as number) : 0);

/* ---------------- applying what other devices sent ---------------- */
type Change = [string, string, Record<string, any> | null]; // table, key (json array), row or null = deleted

function pendingMap() {
  const m = new Map<string, { ins: boolean }>();
  for (const r of rows("SELECT tbl, pk, op FROM main._sync_out ORDER BY seq")) {
    const k = r.tbl + "\u0000" + r.pk;
    const e = m.get(k) ?? { ins: false };
    if (r.op === "i") e.ins = true;
    m.set(k, e);
  }
  return m;
}
/** give a record made on this device (not yet sent) a new number, and update everything pointing to it */
function renumber(t: TableInfo, oldId: number, avoid: number) {
  const col = t.pk[0];
  const max = Number(rows(`SELECT max(${q(col)}) AS m FROM main.${q(t.name)}`)[0]?.m ?? 0);
  const seq = Number(rows("SELECT seq FROM main.sqlite_sequence WHERE name = ?", [t.name])[0]?.seq ?? 0);
  const nid = Math.max(max, seq, avoid) + 1;
  db().run(`UPDATE main.${q(t.name)} SET ${q(col)} = ? WHERE ${q(col)} = ?`, [nid, oldId]);
  for (const c of TB) {
    for (const fk of rows(`PRAGMA main.foreign_key_list(${q(c.name)})`)) {
      if (fk.table === t.name && (fk.to == null || fk.to === col)) db().run(`UPDATE main.${q(c.name)} SET ${q(fk.from)} = ? WHERE ${q(fk.from)} = ?`, [nid, oldId]);
    }
  }
  // what is waiting to be sent about the old number was only ever on this device
  db().run("DELETE FROM main._sync_out WHERE tbl = ? AND pk = ?", [t.name, JSON.stringify([oldId])]);
  if (seq < nid) db().run("UPDATE main.sqlite_sequence SET seq = ? WHERE name = ?", [nid, t.name]);
}

function applyChanges(ch: Change[]) {
  const d = db();
  d.exec("PRAGMA foreign_keys = OFF"); // the other device already did the cascades; order inside a batch is free
  d.exec("BEGIN");
  try {
    // 1) clashes between new records from both sides (triggers still on, so the renumbering is sent too)
    let pend = pendingMap();
    const maxIn = new Map<string, number>();
    for (const [tbl, k, row] of ch) if (row && TBM.get(tbl)?.intPk) maxIn.set(tbl, Math.max(maxIn.get(tbl) ?? 0, Number(JSON.parse(k)[0])));
    for (const [tbl, k, row] of ch) {
      const t = TBM.get(tbl);
      if (!row || !t?.intPk) continue;
      const p = pend.get(tbl + "\u0000" + k);
      if (p?.ins) {
        renumber(t, Number(JSON.parse(k)[0]), maxIn.get(tbl) ?? 0);
        pend = pendingMap();
      }
    }
    // 2) the changes themselves (triggers off: they must not be sent back)
    dropTriggers();
    for (const [tbl, k, row] of ch) {
      const t = TBM.get(tbl);
      if (!t) continue;
      if (pend.has(tbl + "\u0000" + k)) continue; // this device changed it too and will send its version
      const kv = JSON.parse(k) as any[];
      const where = t.pk.map((c) => `${q(c)} = ?`).join(" AND ");
      try {
        if (!row) d.run(`DELETE FROM main.${q(t.name)} WHERE ${where}`, kv);
        else {
          const cols = t.cols.filter((c) => c in row);
          const upd = cols.filter((c) => !t.pk.includes(c));
          d.run(
            `INSERT INTO main.${q(t.name)} (${cols.map(q).join(",")}) VALUES (${cols.map(() => "?").join(",")})
             ON CONFLICT (${t.pk.map(q).join(",")}) DO ${upd.length ? `UPDATE SET ${upd.map((c) => `${q(c)} = excluded.${q(c)}`).join(",")}` : "NOTHING"}`,
            cols.map((c) => row[c]),
          );
        }
      } catch (e) {
        // e.g. the same invoice number made on two devices while offline: keep going, report it
        console.warn("sync: could not apply", tbl, k, e);
        set({ error: "تعذّر دمج بعض السجلات (رقم مكرّر). راجع البيانات." });
      }
    }
    d.exec("COMMIT");
  } catch (e) {
    try {
      d.exec("ROLLBACK");
    } catch {}
    throw e;
  } finally {
    d.exec("PRAGMA foreign_keys = ON");
    installTriggers();
  }
}

/* ---------------- talking to the server ---------------- */
/** another place to keep the entries (e.g. the school's own database); same answers as /api/sync */
export type SyncTransport = (op: string, params: Record<string, string | number>, body?: Uint8Array, method?: string) => Promise<Response>;
let transport: SyncTransport | null = null;
export function setSyncTransport(t: SyncTransport | null) {
  transport = t;
}
/** also keep a full copy at least once a day (the school's database keeps the last 30) */
let dailyCopy = false;
export function keepDailyCopy(on: boolean) {
  dailyCopy = on;
}
async function call(op: string, params: Record<string, string | number>, body?: Uint8Array, method = body ? "POST" : "GET") {
  if (transport) return transport(op, params, body, method);
  const { space } = await keyP!;
  const u = new URL(API, location.origin);
  u.searchParams.set("op", op);
  u.searchParams.set("s", space);
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, String(v));
  const r = await fetch(u, { method, body: body as BodyInit | undefined, cache: "no-store", headers: body ? { "Content-Type": "application/octet-stream" } : undefined });
  if (r.status === 404 && !r.headers.get("content-type")?.includes("json")) throw new Error("خدمة المزامنة غير موجودة على هذا الموقع (يجب نشره من GitHub)");
  return r;
}

let snapHint = 0;
let liteHint = 0; // newest copy without the private part (-1: none yet)
let headHint = 0;
async function pull() {
  for (let guard = 0; guard < 50; guard++) {
    const since = Number(meta("since") ?? 0);
    const r = await call("pull", { since });
    if (!r.ok) throw new Error("pull " + r.status);
    const j = (await r.json()) as { entries: { n: number; d: string; f?: string }[]; head: number; snap: number; lite?: number; fin?: boolean; more: boolean };
    snapHint = j.snap;
    if (j.lite !== undefined) liteHint = j.lite;
    if (split && j.fin !== undefined && j.fin !== split.full) {
      const was = split.full;
      split.full = j.fin;
      onSplitChange?.(j.fin);
      // newly allowed to see the private part: take the full copy once
      if (!was && j.fin && j.snap >= 0) { await loadSnapshot(); continue; }
    }
    headHint = j.head;
    let applied = false;
    for (const e of j.entries) {
      if (e.n !== Number(meta("since") ?? 0) + 1) break; // keep strict order
      const msg = JSON.parse(new TextDecoder().decode(await open(b64d(e.d)))) as { dev: string; ch?: Change[]; reset?: number; moved?: boolean };
      if (msg.moved && msg.dev !== meta("dev")) {
        // the data now lives in the school's own database: this old link stops here
        try { localStorage.setItem(`rsync-moved:${APP}`, "1"); } catch {}
        stopSync();
        set({ state: "error", error: "انتقلت البيانات إلى الحفظ على الخادم: سجّل الدخول بحسابك من الإعدادات" });
        return;
      }
      if (msg.reset !== undefined && msg.dev !== meta("dev")) {
        await loadSnapshot(e.n);
      } else if (msg.reset !== undefined) {
        setMeta("since", e.n);
      } else {
        if (msg.dev !== meta("dev")) {
          let ch = msg.ch ?? [];
          if (e.f && split?.full) {
            const fm = JSON.parse(new TextDecoder().decode(await open(b64d(e.f)))) as { ch?: Change[] };
            ch = ch.concat(fm.ch ?? []);
          }
          if (ch.length) {
            applyChanges(ch);
            applied = true;
          }
        }
        setMeta("since", e.n);
      }
    }
    if (applied) set({ version: status.version + 1 });
    await saveNow();
    if (!j.more) return;
  }
}
async function push(): Promise<boolean> {
  const out = rows("SELECT seq, tbl, pk, op, row FROM main._sync_out ORDER BY seq");
  if (!out.length) return true;
  const last = new Map<string, any>();
  for (const r of out) {
    const k = r.tbl + "\u0000" + r.pk;
    last.delete(k); // keep the order of the latest change
    last.set(k, r);
  }
  const ch: Change[] = [...last.values()].map((r) => [r.tbl, r.pk, r.row == null ? null : JSON.parse(r.row)]);
  const maxSeq = out[out.length - 1].seq as number;
  const since = Number(meta("since") ?? 0);
  const [mainCh, privCh] = splitChanges(ch);
  const body = await seal(new TextEncoder().encode(JSON.stringify({ dev: meta("dev"), ch: mainCh })));
  const params: Record<string, string | number> = { since };
  if (privCh.length) params.f = b64e(await seal(new TextEncoder().encode(JSON.stringify({ dev: meta("dev"), ch: privCh }))));
  const r = await call("push", params, body);
  if (r.status === 409) return false; // someone sent first: read theirs, then try again
  if (!r.ok) throw new Error("push " + r.status + " " + (await r.text().catch(() => "")));
  const j = (await r.json()) as { n: number };
  db().run("DELETE FROM main._sync_out WHERE seq <= ?", [maxSeq]);
  setMeta("since", j.n);
  headHint = j.n;
  await saveNow();
  return true;
}
async function uploadSnapshot(asReset: boolean) {
  const since = Number(meta("since") ?? 0);
  const bytes = exportBytes();
  if (split) {
    // the copy without the private part, for every device; the full copy only from a device that has it all
    const lite = await seal(await transformBytes(bytes, stripPrivate));
    const rl = await call("snap", { n: since, fin: 0 }, lite, "PUT");
    if (!rl.ok) throw new Error("snapshot " + rl.status + " " + (await rl.text().catch(() => "")));
    liteHint = since;
  }
  if (!split || split.full) {
    const body = await seal(bytes);
    const r = await call("snap", { n: since, fin: 1 }, body, "PUT");
    if (!r.ok) throw new Error("snapshot " + r.status + " " + (await r.text().catch(() => "")));
  }
  snapHint = since;
  setMeta("snapAt", Date.now());
  if (asReset) {
    // tell the other devices to load this copy
    const e = await seal(new TextEncoder().encode(JSON.stringify({ dev: meta("dev"), reset: since })));
    const p = await call("push", { since }, e);
    if (!p.ok) throw new Error("reset " + p.status);
    setMeta("since", ((await p.json()) as { n: number }).n);
    await saveNow();
  }
}
/** replace this device's data with the stored copy (joining, or after another device restored a backup) */
async function loadSnapshot(atEntry?: number) {
  const r = await call("snap", {});
  if (!r.ok) throw new Error("لم يُعثر على نسخة البيانات على الخادم");
  const n = Number(r.headers.get("x-n") ?? 0);
  const bytes = await open(new Uint8Array(await r.arrayBuffer()));
  const dev = meta("dev") ?? crypto.randomUUID();
  replacing = true;
  try {
    await restoreBytes(bytes);
  } finally {
    replacing = false;
  }
  ensureTables();
  db().exec("DELETE FROM main._sync_out; DELETE FROM main._sync_meta;");
  setMeta("dev", dev);
  setMeta("since", Math.max(n, atEntry ?? 0));
  installTriggers();
  await saveNow();
  set({ version: status.version + 1 });
}

/* ---------------- the loop ---------------- */
let busy = false;
let again = false;
let timer: ReturnType<typeof setTimeout> | null = null;
let lastActivity = Date.now();
let replacing = false;
export async function syncNow() {
  if (!status.on) return;
  if (busy) {
    again = true;
    return;
  }
  busy = true;
  set({ state: "syncing" });
  try {
    let tries = 0;
    do {
      again = false;
      const before = status.version;
      await pull();
      if (!(await push())) {
        again = true;
        if (++tries > 5) throw new Error("ازدحام في المزامنة");
      }
      if (status.version !== before) lastActivity = Date.now();
    } while (again);
    if (!status.on) return; // stopped while syncing (e.g. the data moved)
    const copyDue = dailyCopy && headHint > snapHint && Date.now() - Number(meta("snapAt") ?? 0) > 864e5;
    const liteMissing = !!split?.full && liteHint < 0;
    if ((headHint - snapHint >= SNAP_EVERY || copyDue || liteMissing) && pendingCount() === 0) await uploadSnapshot(false).catch(() => {});
    set({ state: "ok", last: Date.now(), pending: pendingCount(), error: status.error?.startsWith("تعذّر دمج") ? status.error : undefined });
  } catch (e) {
    const msg = String((e as Error)?.message ?? e);
    set({ state: navigator.onLine === false || /fetch|network|Failed/i.test(msg) ? "offline" : "error", error: msg, pending: pendingCount() });
  } finally {
    busy = false;
    schedule();
  }
}
function schedule(ms?: number) {
  if (timer) clearTimeout(timer);
  if (!status.on) return;
  const idle = Date.now() - lastActivity > 120000;
  const hidden = typeof document !== "undefined" && document.visibilityState === "hidden";
  const wait = ms ?? (hidden ? 60000 : status.state === "offline" || status.state === "error" ? 15000 : idle ? 20000 : 4000);
  timer = setTimeout(() => void syncNow(), wait);
}

/* ---------------- turning it on and off ---------------- */
let started = false;
/** call once after the database is open */
export function startSync(app: string) {
  APP = app;
  if (started) return;
  started = true;
  onDbEvent((ev) => {
    if (!status.on) return;
    if (ev === "reopened") installTriggers();
    else if (ev === "changed") {
      lastActivity = Date.now();
      set({ pending: pendingCount() });
      schedule(400);
    } else if (ev === "replaced" && !replacing) {
      // a backup was restored or the data was erased here: this becomes everyone's data
      ensureTables();
      const dev = meta("dev") ?? crypto.randomUUID();
      db().exec("DELETE FROM main._sync_out; DELETE FROM main._sync_meta;");
      setMeta("dev", dev);
      setMeta("since", headHint);
      installTriggers();
      void (async () => {
        try {
          await pullHeadOnly();
          await uploadSnapshot(true);
          set({ state: "ok", last: Date.now(), pending: 0 });
        } catch (e) {
          set({ state: "error", error: String((e as Error)?.message ?? e) });
        }
      })();
    }
  });
  const code = syncCode();
  if (!code) return;
  keyP = deriveKeys(code);
  ensureTables();
  if (!meta("dev")) setMeta("dev", crypto.randomUUID());
  set({ on: true, state: "syncing" });
  installTriggers();
  wireOnce();
  void syncNow();
}
/** only learn the latest entry number, without applying anything */
async function pullHeadOnly() {
  const r = await call("pull", { since: 1e12 });
  const j = (await r.json()) as { head: number };
  setMeta("since", j.head);
}

/** first device: make a new code and upload this device's data */
export async function createSync(app: string, withCode?: string): Promise<string> {
  APP = app;
  const code = withCode ? normCode(withCode) : newCode();
  keyP = deriveKeys(code);
  ensureTables();
  db().exec("DELETE FROM main._sync_out; DELETE FROM main._sync_meta;");
  setMeta("dev", crypto.randomUUID());
  setMeta("since", 0);
  await pullHeadOnly();
  if (Number(meta("since")) !== 0) throw new Error("هذا الرمز مستخدم من قبل، أعد المحاولة");
  await uploadSnapshot(false);
  localStorage.setItem(LS(), code);
  status.on = true;
  installTriggers();
  await saveNow();
  set({ on: true, state: "ok", last: Date.now(), pending: 0 });
  wireOnce();
  return prettyCode(code);
}
/** another device: enter the code; this device's data is replaced by the shared data */
export async function joinSync(app: string, code: string) {
  APP = app;
  if (normCode(code).length !== 16) throw new Error("الرمز يتكون من ١٦ حرفاً ورقماً");
  keyP = deriveKeys(code);
  ensureTables();
  let ok = false;
  try {
    status.on = true;
    await loadSnapshot();
    ok = true;
  } catch (e) {
    status.on = false;
    const m = String((e as Error)?.message ?? e);
    throw new Error(/decrypt|OperationError/i.test(m) ? "الرمز غير صحيح" : m.includes("لم يُعثر") ? "لا توجد بيانات بهذا الرمز — تأكد من الرمز" : m);
  }
  if (ok) {
    localStorage.setItem(LS(), normCode(code));
    set({ on: true });
    wireOnce();
    await syncNow();
  }
}
/** tell the other devices on this (old) link that the data moved elsewhere, then stop */
export async function announceMoved() {
  if (!status.on || !keyP) return;
  await syncNow();
  for (let i = 0; i < 5; i++) {
    const since = Number(meta("since") ?? 0);
    const body = await seal(new TextEncoder().encode(JSON.stringify({ dev: meta("dev"), moved: true })));
    const r = await call("push", { since }, body);
    if (r.ok) break;
    if (r.status === 409) { await pull(); continue; }
    throw new Error("moved " + r.status);
  }
  stopSync();
}
export function stopSync() {
  try {
    localStorage.removeItem(LS());
  } catch {}
  if (timer) clearTimeout(timer);
  dropTriggers();
  try {
    db().exec("DELETE FROM main._sync_out; DELETE FROM main._sync_meta;");
  } catch {}
  void saveNow();
  set({ on: false, state: "off", pending: 0, error: undefined });
}
function wireOnce() {
  if (wired) return;
  wired = true;
  document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && void syncNow());
  window.addEventListener("online", () => void syncNow());
  window.addEventListener("focus", () => void syncNow());
  schedule();
}
let wired = false;
