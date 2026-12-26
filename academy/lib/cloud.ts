// Central school accounts (Supabase). The publishable key is public by design:
// every permission is enforced on the server by row-level security and the admin_* functions.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Role } from "./auth";

export const CLOUD_URL = "https://htggywpbbaceijxiixyf.supabase.co";
export const CLOUD_KEY = "sb_publishable_WOwSV06zfqirtdkJ0xptcA_56C9D2za";
export const LOGIN_DOMAIN = "rahman.app";

let client: SupabaseClient | null = null;
export function cloud(): SupabaseClient {
  if (!client) client = createClient(CLOUD_URL, CLOUD_KEY, { auth: { persistSession: true, autoRefreshToken: true, storageKey: "ra_cloud" } });
  return client;
}

export type CloudRole = "manager" | "admin" | "examiner" | "accountant" | "teacher" | "student";
export const CLOUD_ROLE_LABELS: Record<CloudRole, string> = {
  manager: "المدير والمالي",
  admin: "إداري",
  examiner: "مختبِر/ة",
  accountant: "محاسب/ة",
  teacher: "معلم/ة",
  student: "طالب/ة (رفيق الحفظ)",
};
export type Center = { id: number; name: string; has_male: boolean; has_female: boolean; active: boolean };
export type Scope = { center_id: number; section: "male" | "female" };
export type Account = {
  id: string; full_name: string; username: string | null; phone: string | null; gender: "male" | "female" | null;
  is_founder: boolean; active: boolean; created_at: string; roles: CloudRole[]; scopes: Scope[]; apps: AppId[];
};
/** the other apps an account may open (supabase/012_app_access.sql); the academy itself goes by the roles */
export type AppId = "rafiq" | "talaqa" | "hisabati" | "matjari";
export const APP_LABELS: Record<AppId, string> = { rafiq: "رفيق الحفظ", talaqa: "طلاقة", hisabati: "حساباتي", matjari: "متجري" };
export const SECTION_LABELS = { male: "ذكور", female: "إناث" } as const;

/** "ahmad" -> ahmad@rahman.app ; a full email stays as it is. */
export const loginToEmail = (login: string) => {
  const l = login.trim().toLowerCase();
  return l.includes("@") ? l : `${l}@${LOGIN_DOMAIN}`;
};

/** The highest cloud role decides what the account may open in this app. */
export function localRoleFor(roles: CloudRole[], isFounder: boolean): Role {
  if (isFounder || roles.includes("manager")) return "admin";
  if (roles.includes("admin") || roles.includes("examiner")) return "staff";
  if (roles.includes("accountant")) return "accountant";
  return "teacher";
}

// A local account linked to the school account keeps its link inside password_hash:
//   cloud|<uuid>|<email>|<salt:hash>   (the last part lets it open offline with the same password)
export const isCloudHash = (h: string) => h.startsWith("cloud|");
export function parseCloudHash(h: string) {
  const [, id, email, local] = h.split("|");
  return { id, email, local: local ?? "" };
}
export const makeCloudHash = (id: string, email: string, localHash: string) => `cloud|${id}|${email}|${localHash}`;

export type CloudLogin =
  | { ok: true; id: string; email: string; name: string; roles: CloudRole[]; isFounder: boolean }
  | { ok: false; reason: "invalid" | "disabled" | "offline"; message: string };

export async function cloudSignIn(email: string, password: string): Promise<CloudLogin> {
  try {
    const { data, error } = await cloud().auth.signInWithPassword({ email, password });
    if (error || !data.user) {
      const m = (error?.message ?? "").toLowerCase();
      if (m.includes("banned")) return { ok: false, reason: "disabled", message: "هذا الحساب معطّل، راجع المدير" };
      if (m.includes("fetch") || m.includes("network") || error?.status === 0) return { ok: false, reason: "offline", message: "لا يوجد اتصال بالإنترنت" };
      return { ok: false, reason: "invalid", message: "اسم المستخدم أو كلمة المرور غير صحيحة" };
    }
    return await cloudProfile(data.user.id, email);
  } catch {
    return { ok: false, reason: "offline", message: "لا يوجد اتصال بالإنترنت" };
  }
}

/** the school account's name, roles and state (after a password or Google sign-in) */
export async function cloudProfile(uid: string, email: string): Promise<CloudLogin> {
  const [{ data: p, error: pe }, { data: r }] = await Promise.all([
    cloud().from("profiles").select("full_name, is_founder, active").eq("id", uid).single(),
    cloud().from("user_roles").select("role").eq("user_id", uid),
  ]);
  if (pe) {
    await cloud().auth.signOut({ scope: "local" });
    if (/0 rows|PGRST116/i.test(pe.message + (pe.code ?? ""))) return { ok: false, reason: "invalid", message: "هذا الحساب غير مسجّل في المدرسة. ادخل أولاً باسم المستخدم وكلمة المرور ثم اربط Google من الإعدادات" };
    return { ok: false, reason: "invalid", message: `تعذّرت قراءة بيانات الحساب من الخادم (${pe.message})` };
  }
  if (!p || !p.active) {
    await cloud().auth.signOut();
    return { ok: false, reason: "disabled", message: "هذا الحساب معطّل، راجع المدير" };
  }
  const roles = (r ?? []).map((x) => x.role as CloudRole);
  if (!roles.length && !p.is_founder) {
    await cloud().auth.signOut({ scope: "local" });
    return { ok: false, reason: "invalid", message: "هذا الحساب غير مرتبط بالمدرسة. ادخل باسم المستخدم وكلمة المرور ثم اربط Google من الإعدادات" };
  }
  return { ok: true, id: uid, email, name: p.full_name || email.split("@")[0], roles, isFounder: p.is_founder };
}

export async function cloudSignOut() {
  try { await cloud().auth.signOut({ scope: "local" }); } catch { /* offline */ }
}

export async function cloudMe() {
  const { data } = await cloud().auth.getSession();
  const uid = data.session?.user.id;
  if (!uid) return null;
  const { data: me } = await cloud().rpc("is_manager");
  return { id: uid, email: data.session!.user.email ?? "", isManager: !!me };
}

export async function loadAccounts(): Promise<{ centers: Center[]; accounts: Account[] }> {
  const c = cloud();
  const [centers, profiles, roles, scopes] = await Promise.all([
    c.from("centers").select("*").order("id"),
    c.from("profiles").select("*").order("created_at"),
    c.from("user_roles").select("*"),
    c.from("user_scopes").select("*"),
  ]);
  const err = centers.error || profiles.error || roles.error || scopes.error;
  if (err) throw new Error(err.message);
  const access = await c.rpc("admin_app_access"); // before 012 is installed: nobody has other apps
  const apps = (access.data ?? []) as { user_id: string; app: AppId }[];
  const accounts = (profiles.data ?? []).map((p) => ({
    ...p,
    roles: (roles.data ?? []).filter((r) => r.user_id === p.id).map((r) => r.role as CloudRole),
    scopes: (scopes.data ?? []).filter((s) => s.user_id === p.id).map((s) => ({ center_id: s.center_id, section: s.section })),
    apps: apps.filter((a) => a.user_id === p.id).map((a) => a.app),
  })) as Account[];
  return { centers: (centers.data ?? []) as Center[], accounts };
}

/** Server errors come back with our Arabic messages; anything else gets a plain explanation. */
export function cloudError(e: unknown): string {
  const m = (e as { message?: string })?.message ?? String(e);
  if (/[\u0600-\u06FF]/.test(m)) return m;
  if (/fetch|network/i.test(m)) return "لا يوجد اتصال بالإنترنت";
  if (/JWT|not authenticated|permission/i.test(m)) return "انتهت جلسة حساب المدرسة، سجّل الدخول مرة أخرى";
  return m;
}

async function call(fn: string, args: Record<string, unknown>) {
  const { data, error } = await cloud().rpc(fn, args);
  if (error) throw new Error(error.message);
  return data;
}
export const createAccount = (a: { login: string; password: string; full_name: string; roles: CloudRole[]; scopes: Scope[]; phone?: string; gender?: string }) =>
  call("admin_create_user", { p_login: a.login, p_password: a.password, p_full_name: a.full_name, p_roles: a.roles, p_scopes: a.scopes, p_phone: a.phone || null, p_gender: a.gender || null });
export const updateAccount = (id: string, a: { full_name: string; roles: CloudRole[]; scopes: Scope[]; phone?: string; gender?: string }) =>
  call("admin_update_user", { p_user: id, p_full_name: a.full_name, p_roles: a.roles, p_scopes: a.scopes, p_phone: a.phone || null, p_gender: a.gender || null });
export const setAccountApps = (id: string, apps: AppId[]) => call("admin_set_apps", { p_user: id, p_apps: apps });
export const setAccountActive = (id: string, active: boolean) => call("admin_set_active", { p_user: id, p_active: active });
export const deleteAccount = (id: string) => call("admin_delete_user", { p_user: id });
export const setAccountPassword = (id: string, password: string) => call("admin_set_password", { p_user: id, p_password: password });
