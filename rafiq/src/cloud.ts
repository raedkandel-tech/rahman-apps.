// The school's accounts (Supabase): the student sends a recitation to the sheikh, the sheikh
// marks the words, and both see it. Same accounts as the academy app.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { useSyncExternalStore } from "react";
import { EN, L, LOCALE } from "./i18n";

const URL = "https://htggywpbbaceijxiixyf.supabase.co";
const KEY = "sb_publishable_WOwSV06zfqirtdkJ0xptcA_56C9D2za"; // public key: the tables are protected by row-level security
const DOMAIN = "rahman.app";

let client: SupabaseClient | null = null;
export const cloud = () => (client ??= createClient(URL, KEY, { auth: { storageKey: "rafiq_cloud", persistSession: true, autoRefreshToken: true, flowType: "pkce" } }));

export type Me = { id: string; name: string; roles: string[]; reviewer: boolean; student: boolean };
const ME_KEY = "rafiq:me";
let me: Me | null = (() => {
  try {
    return JSON.parse(localStorage.getItem(ME_KEY) || "null");
  } catch {
    return null;
  }
})();
const subs = new Set<() => void>();
const setMe = (m: Me | null) => {
  me = m;
  if (m) localStorage.setItem(ME_KEY, JSON.stringify(m));
  else localStorage.removeItem(ME_KEY);
  subs.forEach((f) => f());
};
export const useMe = () =>
  useSyncExternalStore(
    (cb) => {
      subs.add(cb);
      return () => subs.delete(cb);
    },
    () => me,
  );
export const getMe = () => me;

const loginToEmail = (l: string) => (l.includes("@") ? l.trim().toLowerCase() : `${l.trim().toLowerCase()}@${DOMAIN}`);

export async function signIn(login: string, password: string): Promise<string | null> {
  try {
    const { data, error } = await cloud().auth.signInWithPassword({ email: loginToEmail(login), password });
    if (error) return /banned/i.test(error.message) ? L("هذا الحساب موقوف، راجع إدارة المدرسة", "This account is suspended; contact the school") : /invalid/i.test(error.message) ? L("اسم المستخدم أو كلمة المرور غير صحيحة", "Wrong username or password") : error.message;
    const err = await loadMe(data.user!.id, login);
    if (err) await cloud().auth.signOut();
    return err;
  } catch {
    return L("لا يوجد اتصال بالإنترنت", "No internet connection");
  }
}

/** the account's name and roles (after a password or Google sign-in) */
async function loadMe(uid: string, login: string): Promise<string | null> {
  try {
    const [p, r] = await Promise.all([cloud().from("profiles").select("full_name, username, active").eq("id", uid).single(), cloud().from("user_roles").select("role").eq("user_id", uid)]);
    if (p.error) return L("تعذّرت قراءة بيانات الحساب من الخادم", "Could not read the account from the server");
    const roles = (r.data ?? []).map((x) => x.role as string);
    setMe({
      id: uid,
      name: p.data.full_name || p.data.username || login,
      roles,
      reviewer: roles.some((x) => ["manager", "admin", "examiner", "teacher"].includes(x)),
      student: roles.includes("student"),
    });
    return null;
  } catch {
    return L("لا يوجد اتصال بالإنترنت", "No internet connection");
  }
}
/** the lock screen: Google, and the roles of an account that came back from Google */
export async function googleSignIn() {
  const { error } = await cloud().auth.signInWithOAuth({ provider: "google", options: { redirectTo: location.origin + location.pathname + "?via=google" } });
  if (error) throw new Error(error.message);
}
export async function ensureMe() {
  const q = new URLSearchParams(location.search);
  if (q.get("via") || q.get("code")) history.replaceState(null, "", location.pathname + location.hash);
  const u = (await cloud().auth.getSession()).data.session?.user;
  if (u && getMe()?.id !== u.id) await loadMe(u.id, (u.email ?? "").split("@")[0]);
}

export async function signOut() {
  try {
    await cloud().auth.signOut();
  } catch {
    /* offline */
  }
  setMe(null);
}

export type Recitation = {
  id: string;
  student_id: string;
  student_name: string;
  a0: number;
  a1: number;
  title: string;
  audio_path: string | null;
  secs: number | null;
  auto_pct: number | null;
  note: string | null;
  status: "new" | "reviewed";
  grade: number | null;
  comment: string | null;
  reviewed_at: string | null;
  created_at: string;
  marks: number;
};
export type MarkRow = { id: number; recitation_id: string; ayah: number; word: number; kind: "hifz" | "tajweed"; rule: string | null; comment: string | null };

const fail = (e: { message: string } | null) => {
  if (e) throw new Error(/JWT|session/i.test(e.message) ? L("انتهت الجلسة، سجّل الدخول من جديد", "Your session ended; sign in again") : e.message);
};

export async function sendRecitation(r: { a0: number; a1: number; title: string; audio: Blob; secs: number; auto_pct?: number; auto_marks?: unknown; note?: string }) {
  const m = getMe();
  if (!m) throw new Error(L("سجّل الدخول بحساب المدرسة أولاً", "Sign in with your school account first"));
  const ext = r.audio.type.includes("webm") ? "webm" : r.audio.type.includes("mp4") ? "m4a" : r.audio.type.includes("ogg") ? "ogg" : "wav";
  const path = `${m.id}/${Date.now().toString(36)}.${ext}`;
  const up = await cloud().storage.from("recitations").upload(path, r.audio, { contentType: r.audio.type || "audio/wav" });
  fail(up.error);
  const ins = await cloud()
    .from("recitations")
    .insert({ a0: r.a0, a1: r.a1, title: r.title, audio_path: path, secs: Math.round(r.secs), auto_pct: r.auto_pct ?? null, auto_marks: r.auto_marks ?? [], note: r.note || null })
    .select("id")
    .single();
  if (ins.error) await cloud().storage.from("recitations").remove([path]);
  fail(ins.error);
  return ins.data!.id as string;
}

export async function listRecitations(status?: "new" | "reviewed"): Promise<Recitation[]> {
  const { data, error } = await cloud().rpc("recitation_list", { p_status: status ?? null });
  fail(error);
  return (data ?? []) as Recitation[];
}
export async function getMarks(id: string): Promise<MarkRow[]> {
  const { data, error } = await cloud().from("recitation_marks").select("*").eq("recitation_id", id).order("ayah").order("word");
  fail(error);
  return (data ?? []) as MarkRow[];
}
export async function getAutoMarks(id: string): Promise<{ ayah: number; i: number; st: string; said?: string }[]> {
  const { data } = await cloud().from("recitations").select("auto_marks").eq("id", id).single();
  return (data?.auto_marks ?? []) as { ayah: number; i: number; st: string; said?: string }[];
}
export async function audioUrl(path: string) {
  const { data, error } = await cloud().storage.from("recitations").createSignedUrl(path, 3600);
  fail(error);
  return data!.signedUrl;
}
export async function addMark(m: Omit<MarkRow, "id">) {
  const { data, error } = await cloud().from("recitation_marks").insert(m).select("*").single();
  fail(error);
  return data as MarkRow;
}
export async function removeMark(id: number) {
  fail((await cloud().from("recitation_marks").delete().eq("id", id)).error);
}
export async function saveReview(id: string, grade: number, comment: string) {
  const m = getMe();
  fail((await cloud().from("recitations").update({ status: "reviewed", grade, comment: comment || null, reviewer: m?.id, reviewed_at: new Date().toISOString() }).eq("id", id)).error);
}
export async function deleteRecitation(r: Recitation) {
  if (r.audio_path) await cloud().storage.from("recitations").remove([r.audio_path]);
  fail((await cloud().from("recitations").delete().eq("id", r.id)).error);
}

/** today's totals for the leaderboard */
export async function syncDaily(day: string, ayat: number, secs: number, pages: number) {
  if (!getMe()) return;
  try {
    await cloud().from("rafiq_daily").upsert({ user_id: getMe()!.id, day, ayat, secs, pages });
  } catch {
    /* offline: next time */
  }
}
export async function leaderboard(days: number): Promise<{ name: string; ayat: number; secs: number; pages: number; me: boolean }[]> {
  const { data, error } = await cloud().rpc("rafiq_leaderboard", { p_days: days });
  fail(error);
  return data ?? [];
}
