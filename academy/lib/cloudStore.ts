// The academy's data kept in the school's own database (Supabase), opened with the school account
// (username + password, or Google). Same sync engine as before (lib/sync.ts), only the place changes:
// - every change is sent within seconds as a numbered entry; full copies are kept (the last 30);
// - a new phone: sign in → the data comes back;
// - the data is encrypted with a key that only the academy's managers can read.

import { cloud, cloudError } from "./cloud";
import { announceMoved, createSync, keepDailyCopy, joinSync, setSyncSplit, setSyncTransport, stopSync, syncCode, syncNow, syncStatus, type SyncTransport } from "./sync";
import { all, get } from "./db";
import { saveNow } from "./sqlite";
import { cloudSpace, DEFAULT_DB, forget, joined, pending, remember, setCurrent, setPending, SYNC_KEY, type Space } from "./space";

export { cloudSpace, type Space };
const APP = "academy";
export const movedAway = () => { try { return localStorage.getItem(`rsync-moved:${APP}`) === "1"; } catch { return false; } };

/* ---------------- bytes ⇄ text ---------------- */
function b64(u: Uint8Array) {
  let s = "";
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(s);
}
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json" } });

async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await cloud().rpc(fn, args);
  if (error) {
    if (/Could not find the function|does not exist|PGRST202/i.test(error.message + (error.code ?? ""))) throw new Error("الخادم غير مجهّز بعد: شغّل ملفات supabase/004 و006 في Supabase");
    throw new Error(cloudError(error));
  }
  return data as T;
}

/** the same questions and answers as /api/sync, asked to the database */
export function cloudTransport(spaceId: string): SyncTransport {
  return async (op, params, body, method) => {
    if (op === "pull") return json(await rpc("academy_pull", { p_space: spaceId, p_since: Number(params.since ?? 0) }));
    if (op === "push") {
      const n = await rpc<number>("academy_push", { p_space: spaceId, p_since: Number(params.since ?? 0), p_d: b64(body!), p_f: params.f ? String(params.f) : null });
      return n < 0 ? json({ error: "behind" }, 409) : json({ n });
    }
    if (op === "snap" && method === "PUT") {
      await rpc("academy_snap_put", { p_space: spaceId, p_n: Number(params.n ?? 0), p_d: b64(body!), p_fin: Number(params.fin ?? 1) !== 0 });
      return json({ ok: true });
    }
    if (op === "snap") {
      const rows = await rpc<{ n: number; d: string }[]>("academy_snap_get", { p_space: spaceId, p_n: null });
      if (!rows?.length) return json({ error: "none" }, 404);
      return new Response(unb64(rows[0].d) as BodyInit, { status: 200, headers: { "x-n": String(rows[0].n) } });
    }
    return json({ error: "bad op" }, 400);
  };
}

/** the money: only the manager's and the accountant's devices receive it (supabase/007_finance_split.sql) */
export const FIN_TABLES = ["invoices", "payments", "expenses"];
export const FIN_COLS: Record<string, string[]> = { students: ["monthly_fee", "discount", "currency"], teachers: ["pay_type", "pay_rate", "pay_currency"], plans: ["monthly_fee"] };
const useSpace = (id: string, fin: boolean) => {
  setSyncTransport(cloudTransport(id));
  setSyncSplit({ tables: FIN_TABLES, cols: FIN_COLS, full: fin }, (full) => { const m = joined()[id]; if (m) remember({ ...m, fin: full }); });
  keepDailyCopy(true);
};
/** whether this device holds the center's money */
export const hasFinance = () => { const s = cloudSpace(); return !s || (joined()[s.id]?.fin ?? true) !== false; };

/** call before startSync(): a linked device talks to the database */
export function attachCloud() {
  const s = cloudSpace();
  if (s && !pending()) useSpace(s.id, joined()[s.id]?.fin ?? true);
}

/** the centers this account may open */
export async function mySpaces(): Promise<Space[]> {
  const list = (await rpc<Space[]>("academy_mine", {})) ?? [];
  try { localStorage.setItem("academy:list", JSON.stringify(list.map(({ id, name, center_id }) => ({ id, name, center_id })))); } catch {}
  // a center split into sections (or renamed) since: show its current name
  const cur = cloudSpace();
  const now = cur && list.find((x) => x.id === cur.id);
  if (cur && now && now.name !== cur.name) { setCurrent({ ...cur, name: now.name }); const m = joined()[cur.id]; if (m) remember({ ...m, name: now.name }); }
  return list;
}
/** the last known list (works offline) */
export function knownSpaces(): Space[] {
  try { return JSON.parse(localStorage.getItem("academy:list") ?? "[]") as Space[]; } catch { return []; }
}
/** centers that have no data on the server yet (manager) */
export type FreeCenter = { id: number; name: string; section?: "male" | "female" | null };
export const freeKey = (c: FreeCenter) => (c.section ? `${c.id}:${c.section}` : String(c.id));
export async function freeCenters(): Promise<FreeCenter[]> {
  return (await rpc<FreeCenter[]>("academy_free_centers", {})) ?? [];
}
/** the manager splits a center: the data on the server now is for one section only (supabase/009) */
export async function setSection(section: "male" | "female") {
  const cur = cloudSpace();
  if (!cur) throw new Error("هذا الجهاز غير متصل بالخادم");
  const name = await rpc<string>("academy_set_section", { p_space: cur.id, p_section: section });
  setCurrent({ ...cur, name });
  const m = joined()[cur.id];
  if (m) remember({ ...m, name });
  return name;
}

export async function cloudSession() {
  const { data } = await cloud().auth.getSession();
  return data.session;
}

const newSecret = () => {
  const A = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  return [...crypto.getRandomValues(new Uint8Array(32))].map((x) => A[x % 32]).join("").slice(0, 16);
};

/** first time: this device's data becomes the data of one center on the server */
export async function moveToCloud(center: FreeCenter): Promise<Space> {
  if (cloudSpace()) throw new Error("هذا الجهاز متصل بمركز على الخادم مسبقاً");
  const secret = newSecret();
  // the old link (sync code) tells its other devices that the data moved
  if (syncCode()) {
    try { await announceMoved(); } catch { stopSync(); }
  }
  const id = await rpc<string>("academy_create", { p_center: center.id, p_secret: secret, p_section: center.section ?? null });
  const space: Space = { id, name: center.name, center_id: center.id, db: DEFAULT_DB };
  useSpace(id, true);
  try {
    await createSync(APP, secret);
  } catch (e) {
    setSyncTransport(null);
    throw e;
  }
  remember({ ...space, secret, fin: true });
  setCurrent(space);
  try { localStorage.removeItem(`rsync-moved:${APP}`); } catch {}
  void pushStats();
  return space;
}

/** sends what is waiting, then reopens the app on another center's database */
async function reopenOn(space: Space, p: { op: "join" | "create"; secret: string; login?: boolean } | null, secret?: string) {
  if (syncStatus().on) {
    try { await Promise.race([syncNow(), new Promise((r) => setTimeout(r, 6000))]); } catch {}
  }
  try { await saveNow(); } catch {}
  if (p) setPending({ ...p, space });
  else { setCurrent(space); }
  try {
    if (p) localStorage.removeItem(SYNC_KEY);
    else if (secret) localStorage.setItem(SYNC_KEY, secret);
  } catch {}
  window.location.replace("/");
  return new Promise<never>(() => {});
}

/** opens a center: from this device if it was downloaded before, otherwise downloads it */
export async function switchTo(target: Space, opts: { login?: boolean } = {}): Promise<never> {
  const known = joined()[target.id];
  if (known?.secret && known.db) return reopenOn(known, null, known.secret);
  const full = target.secret ? target : (await mySpaces()).find((x) => x.id === target.id);
  if (!full?.secret) throw new Error("لا تملك صلاحية فتح بيانات هذا المركز");
  return reopenOn({ id: target.id, name: target.name, center_id: target.center_id ?? null, db: `academy@${target.id}`, fin: full.fin !== false }, { op: "join", secret: full.secret, login: opts.login ?? true });
}

/** the manager starts a new center on the server (empty) and opens it */
export async function createCenter(center: FreeCenter): Promise<never> {
  const secret = newSecret();
  const id = await rpc<string>("academy_create", { p_center: center.id, p_secret: secret, p_section: center.section ?? null });
  return reopenOn({ id, name: center.name, center_id: center.id, db: `academy@${id}`, fin: true }, { op: "create", secret, login: true });
}

/** this device takes a center's data from the server (kept apart from what is on the device now) */
export const openFromCloud = (space?: Space) => (async () => {
  const s = space ?? (await mySpaces())[0];
  if (!s) throw new Error("لا توجد بيانات للأكاديمية على الخادم بعد");
  return switchTo(s);
})();

/** right after the app opened on a center that still has to be downloaded or created */
export async function finishPending(): Promise<string | null> {
  const p = pending();
  if (!p) return null;
  useSpace(p.space.id, p.space.fin !== false);
  try {
    if (p.op === "join") await joinSync(APP, p.secret);
    else await createSync(APP, p.secret);
  } catch (e) {
    setSyncTransport(null);
    return String((e as Error)?.message ?? e);
  }
  remember({ ...p.space, secret: p.secret });
  setCurrent(p.space);
  setPending(null);
  try { localStorage.removeItem(`rsync-moved:${APP}`); } catch {}
  if (p.login) await autoLogin();
  void pushStats();
  return null;
}
/** gives up a download that failed: back to the center that was open before */
export function cancelPending() {
  const p = pending();
  setPending(null);
  const cur = cloudSpace();
  const back = cur ? joined()[cur.id] : null;
  try { if (back?.secret) localStorage.setItem(SYNC_KEY, back.secret); } catch {}
  if (p) forget(p.space.id);
  window.location.replace("/");
}

/** the school account signed in on this device opens this center's data without a second login */
async function autoLogin() {
  try {
    const ses = await cloudSession();
    if (!ses) return;
    const { cloudProfile } = await import("./cloud");
    const r = await cloudProfile(ses.user.id, ses.user.email ?? "");
    if (!r.ok) return;
    const { linkLocal } = await import("./localLink");
    const { createSession } = await import("./auth");
    const { logActivity } = await import("./db");
    const id = await linkLocal(r, (ses.user.email ?? "").split("@")[0] || r.email, null);
    await createSession(id);
    logActivity(id, "فتح المركز على هذا الجهاز");
    await saveNow();
  } catch (e) { console.error(e); }
}

/** this device stops (the data on the server stays) */
export function leaveCloud() {
  const cur = cloudSpace();
  stopSync();
  setSyncTransport(null);
  keepDailyCopy(false);
  if (cur) forget(cur.id);
  setCurrent(null);
}

/* ---------------- each center's numbers, for the manager's combined report ---------------- */
let statsAt = 0;
export async function pushStats(force = false) {
  const s = cloudSpace();
  if (!s || pending() || (!force && Date.now() - statsAt < 10 * 60_000)) return;
  statsAt = Date.now();
  const st: Partial<CenterStats> = centerStats();
  if (!hasFinance()) for (const k of ["billed", "income", "expenses", "unpaid"] as const) delete st[k];
  try { await rpc("academy_stats_put", { p_space: s.id, p_stats: st }); } catch { statsAt = 0; }
}
export function centerStats() {
  const month = new Date().toISOString().slice(0, 7);
  const n = (sql: string, ...p: (string | number)[]) => get<{ v: number }>(sql, ...p)?.v ?? 0;
  const byCur = (sql: string, ...p: (string | number)[]) => {
    const o: Record<string, number> = {};
    for (const r of all<{ c: string; v: number }>(sql, ...p)) o[r.c || "USD"] = Math.round(r.v * 100) / 100;
    return o;
  };
  return {
    month,
    students: n("SELECT COUNT(*) AS v FROM students WHERE status IN ('active','trial')"),
    teachers: n("SELECT COUNT(*) AS v FROM teachers WHERE status = 'active'"),
    circles: n("SELECT COUNT(*) AS v FROM circles WHERE status = 'active'"),
    reports: n("SELECT COUNT(*) AS v FROM session_reports WHERE substr(date,1,7) = ?", month),
    absences: n("SELECT COUNT(*) AS v FROM session_reports WHERE substr(date,1,7) = ? AND attendance = 'absent'", month),
    exams: n("SELECT COUNT(*) AS v FROM exams WHERE status = 'scheduled'"),
    billed: byCur("SELECT currency AS c, SUM(amount - discount) AS v FROM invoices WHERE period = ? AND status != 'cancelled' GROUP BY currency", month),
    income: byCur("SELECT currency AS c, SUM(amount) AS v FROM payments WHERE substr(date,1,7) = ? GROUP BY currency", month),
    expenses: byCur("SELECT currency AS c, SUM(amount) AS v FROM expenses WHERE substr(date,1,7) = ? GROUP BY currency", month),
    unpaid: byCur(`SELECT i.currency AS c, SUM(i.amount - i.discount - COALESCE((SELECT SUM(p.amount) FROM payments p WHERE p.invoice_id = i.id),0)) AS v
                     FROM invoices i WHERE i.status IN ('unpaid','partial') GROUP BY i.currency`),
  };
}
export type CenterStats = ReturnType<typeof centerStats>;
export async function allStats(): Promise<{ space_id: string; center_id: number | null; name: string; stats: Partial<CenterStats>; at: string | null }[]> {
  return (await rpc("academy_stats_all", {})) ?? [];
}

export const cloudSyncNow = () => syncNow();
export const cloudStatus = () => syncStatus();

/* ---------------- full copies kept on the server ---------------- */
export type Backup = { n: number; size: number; at: string; by_name: string | null };
export async function listBackups(): Promise<Backup[]> {
  const s = cloudSpace();
  if (!s) return [];
  return (await rpc<Backup[]>("academy_snap_list", { p_space: s.id })) ?? [];
}
async function keyFor(secret: string) {
  const enc = new TextEncoder();
  const raw = await crypto.subtle.importKey("raw", enc.encode(secret), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", salt: enc.encode(`rahman-sync/${APP}`), iterations: 150000, hash: "SHA-256" },
    raw, { name: "AES-GCM", length: 256 }, false, ["decrypt"]);
}
/** a kept copy as a backup file (opens with «استعادة نسخة احتياطية») */
export async function downloadBackup(n: number) {
  const s = cloudSpace();
  if (!s) return;
  const secret = (await mySpaces()).find((x) => x.id === s.id)?.secret;
  const rows = await rpc<{ n: number; d: string; at: string }[]>("academy_snap_get", { p_space: s.id, p_n: n });
  if (!secret || !rows?.length) throw new Error("لم يُعثر على النسخة");
  const data = unb64(rows[0].d);
  const pt = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: data.slice(0, 12) }, await keyFor(secret), data.slice(12)));
  const bytes = new Uint8Array(await new Response(new Blob([pt as BlobPart]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer());
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([bytes as BlobPart], { type: "application/x-sqlite3" }));
  a.download = `academy-${rows[0].at.slice(0, 10)}-${n}.sqlite`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

/* ---------------- Google ---------------- */
export async function googleSignIn(back = "/login/?via=google") {
  const { error } = await cloud().auth.signInWithOAuth({ provider: "google", options: { redirectTo: location.origin + back } });
  if (error) throw new Error(googleError(error.message));
}
export async function linkGoogle() {
  const { error } = await cloud().auth.linkIdentity({ provider: "google", options: { redirectTo: location.origin + "/settings/?linked=google" } });
  if (error) throw new Error(googleError(error.message));
}
export async function googleLinked(): Promise<string | null> {
  const { data } = await cloud().auth.getUserIdentities();
  const g = data?.identities.find((i) => i.provider === "google");
  return g ? String((g.identity_data as { email?: string } | undefined)?.email ?? "Google") : null;
}
function googleError(m: string) {
  if (/provider is not enabled|Unsupported provider/i.test(m)) return "الدخول بحساب Google غير مفعّل بعد في Supabase (راجع خطوات الإعداد)";
  if (/manual linking/i.test(m)) return "ربط Google غير مفعّل: فعّل «Allow manual linking» في Supabase";
  return cloudError({ message: m });
}

/** whether this device holds data that is not on the server */
export const deviceHasData = () => (get<{ c: number }>("SELECT COUNT(*) AS c FROM students")?.c ?? 0) > 0 || all("SELECT 1 FROM invoices LIMIT 1").length > 0;
