// Google sign-in and the automatic backup of the learner's progress (Supabase, supabase/011_app_backups.sql).
// Nobody else can read the copy: each person sees only their own row.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getState, normalize, replaceState, subscribe, type State } from "./store";

const URL_ = "https://htggywpbbaceijxiixyf.supabase.co";
const KEY = "sb_publishable_WOwSV06zfqirtdkJ0xptcA_56C9D2za";
const APP = "talaqa";
const UID = "talaqa:cloud-uid", LAST = "talaqa:cloud-last";

let client: SupabaseClient | null = null;
export function cloud() {
  // pkce: Google sends back ?code=… (the app's own #/ addresses stay untouched)
  if (!client) client = createClient(URL_, KEY, { auth: { persistSession: true, autoRefreshToken: true, storageKey: "talaqa_cloud", flowType: "pkce" } });
  return client;
}
const ls = () => { try { return localStorage; } catch { return null; } };
export const linkedUid = () => ls()?.getItem(UID) ?? null;
export const lastCloud = () => ls()?.getItem(LAST) ?? null;

export type GUser = { id: string; email: string; name: string };
export async function googleUser(): Promise<GUser | null> {
  try {
    const { data } = await cloud().auth.getSession();
    const u = data.session?.user;
    if (!u) return null;
    const m = (u.user_metadata ?? {}) as Record<string, string>;
    return { id: u.id, email: u.email ?? "", name: m.full_name || m.name || "" };
  } catch { return null; }
}
export async function googleSignIn() {
  const { error } = await cloud().auth.signInWithOAuth({ provider: "google", options: { redirectTo: location.origin + location.pathname + "?via=google" } });
  if (error) throw new Error(error.message);
}
export async function unlink() {
  try { await cloud().auth.signOut({ scope: "local" }); } catch {}
  ls()?.removeItem(UID);
}

async function rpc<T>(fn: string, args: Record<string, unknown>) {
  const { data, error } = await cloud().rpc(fn, args);
  if (error) throw new Error(/function|schema cache|does not exist/i.test(error.message) ? "النسخ على الخادم غير مفعّل بعد (الملف 011 في Supabase)" : error.message);
  return data as T;
}
export async function backupNow() {
  await rpc("app_backup_put", { p_app: APP, p_data: JSON.stringify(getState()) });
  const at = new Date().toISOString();
  ls()?.setItem(LAST, at);
  return at;
}
async function cloudCopy(): Promise<State | null> {
  const rows = await rpc<{ data: string }[]>("app_backup_get", { p_app: APP });
  return rows?.[0] ? normalize(JSON.parse(rows[0].data)) : null;
}
export async function restoreNow() {
  const c = await cloudCopy();
  if (!c) throw new Error("لا توجد نسخة على الخادم");
  replaceState(c);
}

/**
 * Back from Google: a phone that has not started (or has almost nothing) takes the server's copy;
 * otherwise this phone's progress is sent up. Returns a message for the user.
 */
export async function finishGoogle(): Promise<{ ok: boolean; msg: string }> {
  const me = await googleUser();
  if (!me) return { ok: false, msg: "لم يكتمل الدخول بحساب Google" };
  const tied = linkedUid();
  if (tied && tied !== me.id) { await cloud().auth.signOut({ scope: "local" }); ls()?.setItem(UID, tied); return { ok: false, msg: "هذا الجوال مربوط بحساب Google آخر" }; }
  const s = getState();
  let copy: State | null = null;
  try { copy = await cloudCopy(); } catch (e) { return { ok: false, msg: (e as Error).message }; }
  ls()?.setItem(UID, me.id);
  const local = Object.keys(s.done).length + s.xp;
  if (copy && (!s.started || local < Object.keys(copy.done).length + copy.xp)) {
    replaceState({ ...copy, started: true });
    ls()?.setItem(LAST, new Date().toISOString());
    return { ok: true, msg: "عاد تقدّمك كاملاً ✓" };
  }
  if (!s.started) {
    const [first, ...rest] = me.name.split(" ");
    replaceState({ ...s, first: first || "", name: first || "", family: rest.slice(-1)[0] || "", started: true });
  }
  try { await backupNow(); } catch {}
  return { ok: true, msg: "رُبط حساب Google ✓ تقدّمك يُحفظ تلقائياً" };
}

/** After signing in at the lock screen with a password: link the backup once (as after Google). */
export async function linkIfNeeded() {
  if (new URLSearchParams(location.search).get("via") === "google") return; // finished by useCloudBoot
  const me = await googleUser();
  if (me && linkedUid() !== me.id) await finishGoogle();
}

/** After every change: send a copy a few seconds later (and when the app is hidden). */
let timer: ReturnType<typeof setTimeout> | undefined, pending = false, started = false;
const flush = async () => {
  if (!pending || !linkedUid() || !navigator.onLine) return;
  pending = false;
  try { await backupNow(); } catch { pending = true; }
};
export function startAutoBackup() {
  if (started) return;
  started = true;
  subscribe(() => {
    if (!linkedUid()) return;
    pending = true;
    clearTimeout(timer);
    timer = setTimeout(() => void flush(), 8000);
  });
  document.addEventListener("visibilitychange", () => document.visibilityState === "hidden" && void flush());
  addEventListener("online", () => void flush());
}
