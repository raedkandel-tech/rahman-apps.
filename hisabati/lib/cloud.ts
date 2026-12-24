// Google sign-in and the automatic backup of this phone's data (same Supabase project as the academy).
// The copy is kept on the server under the person's own account; nobody else can read it
// (row-level security + the hisabati_backup_* functions in supabase/010_hisabati_backup.sql).
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { exportBytes, hasTable, onDbEvent, restoreBytes } from "./sqlite";

export const CLOUD_URL = "https://htggywpbbaceijxiixyf.supabase.co";
export const CLOUD_KEY = "sb_publishable_WOwSV06zfqirtdkJ0xptcA_56C9D2za";
const LAST = "hb:last", UID = "hb:uid";

let client: SupabaseClient | null = null;
export function cloud(): SupabaseClient {
  if (!client) client = createClient(CLOUD_URL, CLOUD_KEY, { auth: { persistSession: true, autoRefreshToken: true, storageKey: "hisabati_cloud" } });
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
export async function googleSignOut() {
  try { await cloud().auth.signOut({ scope: "local" }); } catch {}
  ls()?.removeItem(UID);
}
/** The Google account this phone's data is tied to (set after the first sign-in). */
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
  if (error) throw new Error(/function|schema cache|does not exist/i.test(error.message) ? "النسخ على الخادم غير مفعّل بعد (شغّل الملف 010 في Supabase)" : error.message);
  return data as T;
}
/** Sends a copy of the whole database. keepOld: the server's copy is kept aside first (another phone linked). */
export async function backupNow(keepOld = false) {
  const me = await googleUser();
  if (!me) throw new Error("ادخل بحساب Google أولاً");
  const data = await pack(exportBytes());
  await rpc("hisabati_backup_put", { p_data: data, p_keep_old: keepOld });
  const t = new Date().toISOString();
  ls()?.setItem(LAST, t);
  return t;
}
export type CloudCopy = { slot: "latest" | "daily" | "old"; updated_at: string; size: number };
export const cloudCopies = () => rpc<CloudCopy[]>("hisabati_backup_list");
/** Is there a copy on the server for this Google account? */
export async function cloudHasCopy() {
  return (await cloudCopies()).some((c) => c.slot === "latest");
}
/** Replaces this phone's data with a copy from the server. */
export async function restoreFromCloud(slot: CloudCopy["slot"] = "latest") {
  const rows = await rpc<{ data: string; updated_at: string }[]>("hisabati_backup_get", { p_slot: slot });
  if (!rows?.[0]) throw new Error("لا توجد نسخة على الخادم");
  await restoreBytes(await unpack(rows[0].data), (p) => ["wallets", "transactions", "users"].every((t) => hasTable(p, t)));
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
