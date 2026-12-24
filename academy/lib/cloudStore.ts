// The academy's data kept in the school's own database (Supabase), opened with the school account
// (username + password, or Google). Same sync engine as before (lib/sync.ts), only the place changes:
// - every change is sent within seconds as a numbered entry; full copies are kept (the last 30);
// - a new phone: sign in → the data comes back;
// - the data is encrypted with a key that only the academy's managers can read.

import { cloud, cloudError } from "./cloud";
import { announceMoved, createSync, keepDailyCopy, joinSync, setSyncTransport, stopSync, syncCode, syncNow, syncStatus, type SyncTransport } from "./sync";
import { all, get } from "./db";

const APP = "academy";
const LS = "academy:cloud";
export type Space = { id: string; name: string; secret?: string; head?: number };

export function cloudSpace(): Space | null {
  try {
    const v = localStorage.getItem(LS);
    return v ? (JSON.parse(v) as Space) : null;
  } catch {
    return null;
  }
}
const remember = (s: Space | null) => (s ? localStorage.setItem(LS, JSON.stringify({ id: s.id, name: s.name })) : localStorage.removeItem(LS));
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
    if (/Could not find the function|does not exist|PGRST202/i.test(error.message + (error.code ?? ""))) throw new Error("الخادم غير مجهّز بعد: شغّل ملف supabase/004_academy_cloud.sql في Supabase");
    throw new Error(cloudError(error));
  }
  return data as T;
}

/** the same questions and answers as /api/sync, asked to the database */
export function cloudTransport(spaceId: string): SyncTransport {
  return async (op, params, body, method) => {
    if (op === "pull") return json(await rpc("academy_pull", { p_space: spaceId, p_since: Number(params.since ?? 0) }));
    if (op === "push") {
      const n = await rpc<number>("academy_push", { p_space: spaceId, p_since: Number(params.since ?? 0), p_d: b64(body!) });
      return n < 0 ? json({ error: "behind" }, 409) : json({ n });
    }
    if (op === "snap" && method === "PUT") {
      await rpc("academy_snap_put", { p_space: spaceId, p_n: Number(params.n ?? 0), p_d: b64(body!) });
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

/** call before startSync(): a linked device talks to the database */
export function attachCloud() {
  const s = cloudSpace();
  if (s) { setSyncTransport(cloudTransport(s.id)); keepDailyCopy(true); }
}

/** the academies this account may open (managers) */
export async function mySpaces(): Promise<Space[]> {
  return (await rpc<Space[]>("academy_mine", {})) ?? [];
}

export async function cloudSession() {
  const { data } = await cloud().auth.getSession();
  return data.session;
}

/** first time: this device's data becomes the academy's data on the server */
export async function moveToCloud(name: string): Promise<Space> {
  if ((await mySpaces()).length) throw new Error("بيانات الأكاديمية موجودة على الخادم مسبقاً — استعمل «تنزيل البيانات من الخادم»");
  const A = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const secret = [...crypto.getRandomValues(new Uint8Array(32))].map((x) => A[x % 32]).join("").slice(0, 16);
  // the old link (sync code) tells its other devices that the data moved
  if (syncCode()) {
    try { await announceMoved(); } catch { stopSync(); }
  }
  const id = await rpc<string>("academy_create", { p_name: name, p_secret: secret });
  const space = { id, name };
  setSyncTransport(cloudTransport(id));
  keepDailyCopy(true);
  try {
    await createSync(APP, secret);
  } catch (e) {
    setSyncTransport(null);
    throw e;
  }
  remember(space);
  try { localStorage.removeItem(`rsync-moved:${APP}`); } catch {}
  return space;
}

/** this device takes the academy's data from the server (its own data is replaced) */
export async function openFromCloud(space?: Space): Promise<Space> {
  const s = space ?? (await mySpaces())[0];
  if (!s) throw new Error("لا توجد بيانات للأكاديمية على الخادم بعد");
  const secret = s.secret ?? (await mySpaces()).find((x) => x.id === s.id)?.secret;
  if (!secret) throw new Error("لا تملك صلاحية فتح بيانات الأكاديمية");
  if (syncCode()) stopSync();
  setSyncTransport(cloudTransport(s.id));
  keepDailyCopy(true);
  try {
    await joinSync(APP, secret);
  } catch (e) {
    setSyncTransport(null);
    throw e;
  }
  remember({ id: s.id, name: s.name });
  try { localStorage.removeItem(`rsync-moved:${APP}`); } catch {}
  return s;
}

/** this device stops (the data on the server stays) */
export function leaveCloud() {
  stopSync();
  setSyncTransport(null);
  keepDailyCopy(false);
  remember(null);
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
