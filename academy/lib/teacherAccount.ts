// Teachers with an account on the server (supabase/008_teacher_accounts.sql).
// The manager links a teacher of a center to a school account; the teacher then signs in
// with his name and password (or Google) on any phone, and receives his circles only,
// through the same encrypted teacher copy as the code (lib/share.ts), keyed by a code the
// server hands only to him and to those who run his center.
import { cloud } from "./cloud";
import { cloudSpace } from "./space";
import { createShare, joinTeacher, stopShare, teacherRound } from "./share";
import { createSession } from "./auth";

export type Teaching = { space_id: string; center: string; teacher_id: number; code: string; name: string | null };
export type TeacherLink = { teacher_id: number; user_id: string; full_name: string; username: string | null; active: boolean };

async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await cloud().rpc(fn, args);
  if (error) {
    if (/function .* does not exist|Could not find the function/i.test(error.message)) throw new Error("شغّل الملف supabase/008_teacher_accounts.sql في Supabase أولاً");
    throw Object.assign(new Error(error.message), { code: error.code });
  }
  return data as T;
}

/* ---------------- teacher's phone ---------------- */
const ACCT = "academy:teacher-acct";
export const teacherByAccount = () => { try { return !!localStorage.getItem(ACCT); } catch { return false; } };
const LIST = "academy:teaching"; // the centers he teaches in (names only, for the switcher)
export const myTeaching = async () => {
  const l = await rpc<Teaching[]>("academy_my_teaching");
  try { localStorage.setItem(LIST, JSON.stringify(l.map((x) => ({ space_id: x.space_id, center: x.center })))); } catch {}
  return l;
};
export function teachingList(): { space_id: string; center: string }[] {
  try { return JSON.parse(localStorage.getItem(LIST) || "[]"); } catch { return []; }
}
export function teachingSpace(): string | null {
  try { return JSON.parse(localStorage.getItem(ACCT) || "null")?.space ?? null; } catch { return null; }
}

/** after signing in: this phone becomes the teacher's phone (his circles only) */
export async function joinByAccount(spaceId?: string): Promise<number> {
  const list = await myTeaching();
  if (!list.length) throw new Error("لم تربط الإدارة حسابك بأي معلم بعد. اطلب منهم ربطه من صفحة المعلم.");
  const t = list.find((x) => x.space_id === spaceId) ?? list[0];
  const uid = await joinTeacher(t.code);
  localStorage.setItem(ACCT, JSON.stringify({ space: t.space_id, center: t.center }));
  return uid;
}

/** a teacher in several centers moves to another one (after sending what he wrote) */
export async function switchTeaching(spaceId: string) {
  await teacherRound();
  const { all } = await import("./db");
  if (all("SELECT 1 FROM _share_pending LIMIT 1").length) throw new Error("لم تُرسل تقاريرك بعد. اتصل بالإنترنت ثم حاول مرة أخرى.");
  const uid = await joinByAccount(spaceId);
  await createSession(uid);
  location.replace("/");
}
export function forgetAccount() { try { localStorage.removeItem(ACCT); } catch {} }
export function teachingCenter(): string | null {
  try { return JSON.parse(localStorage.getItem(ACCT) || "null")?.center ?? null; } catch { return null; }
}

/**
 * Is this phone still allowed? "keep" (yes, or cannot tell while offline), a new code to move to
 * (the manager made a new link), or "gone" (unlinked or the account was stopped).
 */
export async function checkAccount(code: string): Promise<"keep" | "gone" | { code: string }> {
  try {
    const list = await myTeaching();
    if (list.some((x) => x.code === code)) return "keep";
    const here = list.find((x) => x.space_id === teachingSpace()) ?? list[0];
    if (here) localStorage.setItem(ACCT, JSON.stringify({ space: here.space_id, center: here.center }));
    return here ? { code: here.code } : "gone";
  } catch (e) {
    const c = (e as { code?: string }).code;
    return c === "42501" || c === "PGRST301" ? "gone" : "keep"; // no longer signed in / not allowed
  }
}

/* ---------------- manager's side ---------------- */
export const teacherLinks = (space: string) => rpc<TeacherLink[]>("academy_teacher_list", { p_space: space });
export const teacherAccounts = () => rpc<{ user_id: string; full_name: string; username: string | null }[]>("academy_teacher_accounts");

/** link the teacher (of the open center) to a school account */
export async function linkTeacher(teacherId: number, name: string, userId: string, by: number | null) {
  const s = cloudSpace();
  if (!s) throw new Error("فعّل حفظ البيانات على الخادم أولاً (الإعدادات)");
  const share = await createShare("teacher", teacherId, by);
  await rpc("academy_teacher_set", { p_space: s.id, p_teacher: teacherId, p_user: userId, p_code: share.code, p_name: name });
}
/** unlink: the teacher's phone loses the center's data when it next connects */
export async function unlinkTeacher(teacherId: number, shareId: number | null, by: number | null) {
  const s = cloudSpace();
  if (!s) return;
  await rpc("academy_teacher_set", { p_space: s.id, p_teacher: teacherId, p_user: null, p_code: null });
  if (shareId) await stopShare(shareId, by);
}
