// Google sign-in and the automatic backup of the shop's data (same Supabase project as the academy).
// The copy is kept on the server under the person's own account; nobody else can read it
// (row-level security + app_backup_* in supabase/011_app_backups.sql and 012_app_access.sql, app 'matjari').
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { exportBytes, hasTable, onDbEvent, restoreBytes } from "./sqlite";

export const CLOUD_URL = "https://htggywpbbaceijxiixyf.supabase.co";
export const CLOUD_KEY = "sb_publishable_WOwSV06zfqirtdkJ0xptcA_56C9D2za";
const APP = "matjari";
const LAST = "mj:last", UID = "mj:uid";

let client: SupabaseClient | null = null;
export function cloud(): SupabaseClient {
  if (!client) client = createClient(CLOUD_URL, CLOUD_KEY, { auth: { persistSession: true, autoRefreshToken: true, storageKey: "matjari_cloud" } });
  return client;
}
const ls = () => { try { return window.localStorage; } catch { return null; } };

export type GoogleUser = { id: string; email: string; name: string };
export async function googleUser(): Promise<GoogleUser | null> {
  try {
    const { data } = await cloud().auth.getSession();
    const u = data.session?.user;
    if (!u) return null;
    const m = (u.user_metadata ?? {}) as Record<string, string>;
    return { id: u.id, email: u.email ?? "", name: m.full_name || m.name || (u.email ?? "").split("@")[0] };
  } catch { return null; }
}
export async function googleSignIn(back: string) {
  const { error } = await cloud().auth.signInWithOAuth({ provider: "google", options: { redirectTo: location.origin + back } });
  if (error) throw new Error(error.message);
}
/** Stops the automatic backup on this phone (the data stays on the phone, the app stays open). */
export function unlinkCloud() { ls()?.removeItem(UID); }
/** The account this phone's data is tied to (set after the first sign-in). */
export const linkedUid = () => ls()?.getItem(UID) ?? null;
export const setLinked = (id: string) => ls()?.setItem(UID, id);
export const lastCloudBackup = () => ls()?.getItem(LAST) ?? null;

/* ---------- packing: gzip + base64 ---------- */
async function pipe(bytes: Uint8Array, s: CompressionStream | DecompressionStream) {
  const out = new Response(new Blob([bytes as BlobPart]).stream().pipeThrough(s));
  return new Uint8Array(await out.arrayBuffer());
}
const b64 = (u: Uint8Array) => { let s = ""; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); };
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
async function pack(bytes: Uint8Array) {
  return typeof CompressionStream !== "undefined" ? "gz:" + b64(await pipe(bytes, new CompressionStream("gzip"))) : "raw:" + b64(bytes);
}
async function unpack(s: string) {
  if (s.startsWith("gz:")) return pipe(unb64(s.slice(3)), new DecompressionStream("gzip"));
  return unb64(s.replace(/^raw:/, ""));
}

/* ---------- backup and restore ---------- */
async function rpc<T>(fn: string, args: Record<string, unknown> = {}) {
  const { data, error } = await cloud().rpc(fn, args);
  if (error) throw new Error(/function|schema cache|does not exist/i.test(error.message) ? "النسخ على الخادم غير مفعّل بعد" : error.message);
  return data as T;
}
/** Sends a copy of the whole shop. */
export async function backupNow() {
  if (!(await googleUser())) throw new Error("ادخل بحسابك أولاً");
  const data = await pack(exportBytes());
  await rpc("app_backup_put", { p_app: APP, p_data: data });
  const t = new Date().toISOString();
  ls()?.setItem(LAST, t);
  return t;
}
/** The copy on the server for this account: its time, or null. */
export async function cloudCopyTime(): Promise<string | null> {
  const rows = await rpc<{ updated_at: string }[]>("app_backup_get", { p_app: APP });
  return rows?.[0]?.updated_at ?? null;
}
/** Replaces this phone's data with the copy from the server. */
export async function restoreFromCloud() {
  const rows = await rpc<{ data: string; updated_at: string }[]>("app_backup_get", { p_app: APP });
  if (!rows?.[0]) throw new Error("لا توجد نسخة على الخادم");
  await restoreBytes(await unpack(rows[0].data), (p) => ["stores", "variants", "sales", "users"].every((t) => hasTable(p, t)));
  ls()?.setItem(LAST, rows[0].updated_at);
}

/* ---------- automatic: a few seconds after each change, and when the app is hidden ---------- */
let timer: ReturnType<typeof setTimeout> | null = null;
let pending = false, started = false;
export const AUTO_DELAY = 8000;
async function flush() {
  if (!pending || !linkedUid() || !navigator.onLine) return;
  pending = false;
  try { await backupNow(); } catch { pending = true; }
}
export function startAutoBackup() {
  if (started) return;
  started = true;
  onDbEvent((e) => {
    if (e === "reopened") return;
    pending = true;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => void flush(), AUTO_DELAY);
  });
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") void flush(); });
  window.addEventListener("online", () => void flush());
}

/* ---------- linking this phone to the signed-in account (runs when the app opens) ---------- */
export type LinkState = "linked" | "restored" | "conflict" | "other" | "none" | "offline";
let linkState: LinkState = "none";
export const currentLink = () => linkState;
/** The account that opened the app keeps this shop's copy:
 *  - a new phone (no shop yet) gets the shop back from the server by itself;
 *  - a phone with a shop and no copy on the server sends its first copy;
 *  - a phone with a shop while the server holds another one waits for the owner's choice (Settings). */
export async function autoLink(hasShop: () => boolean): Promise<LinkState> {
  const me = await googleUser();
  if (!me) return (linkState = "none");
  const tied = linkedUid();
  if (tied && tied !== me.id) return (linkState = "other");
  if (tied) return (linkState = "linked");
  let copy: string | null;
  try { copy = await cloudCopyTime(); } catch { return (linkState = "offline"); }
  if (copy && !hasShop()) {
    await restoreFromCloud();
    setLinked(me.id);
    return (linkState = "restored");
  }
  if (copy) return (linkState = "conflict");
  setLinked(me.id);
  if (hasShop()) backupNow().catch(() => {});
  return (linkState = "linked");
}
/** The owner's choice when both the phone and the server hold a shop. */
export async function resolveConflict(keep: "cloud" | "phone") {
  const me = await googleUser();
  if (!me) throw new Error("ادخل بحسابك أولاً");
  if (keep === "cloud") await restoreFromCloud();
  setLinked(me.id);
  if (keep === "phone") await backupNow();
  linkState = "linked";
}
