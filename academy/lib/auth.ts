import { scrypt } from "scrypt-js";
import { redirect } from "next/navigation";
import { get, run } from "./db";
import { dbKey, DEFAULT_DB } from "./space";

export type Role = "admin" | "accountant" | "staff" | "teacher";
export type User = {
  id: number;
  name: string;
  username: string;
  role: Role;
  teacher_id: number | null;
};

export const ROLE_LABELS: Record<Role, string> = {
  admin: "مدير عام",
  accountant: "محاسب",
  staff: "إداري / مشرف",
  teacher: "معلم/ة",
};

/** What each role may open. */
export const PERMISSIONS: Record<string, Role[]> = {
  dashboard: ["admin", "accountant", "staff", "teacher"],
  students: ["admin", "accountant", "staff", "teacher"],
  students_edit: ["admin", "staff"],
  teachers: ["admin", "staff"],
  circles: ["admin", "staff", "teacher"],
  circles_edit: ["admin", "staff"],
  teachers_edit: ["admin"],
  finance: ["admin", "accountant"],
  reports: ["admin", "staff", "teacher"],
  exams: ["admin", "staff", "teacher"],
  certificates: ["admin", "staff"],
  messages: ["admin", "accountant", "staff"],
  users: ["admin"],
  settings: ["admin"],
};

export function can(user: User | null, perm: keyof typeof PERMISSIONS | string): boolean {
  if (!user) return false;
  return (PERMISSIONS[perm] ?? ["admin"]).includes(user.role);
}

// one sign-in per center database on this device
const sidKey = () => { const k = dbKey(); return k === DEFAULT_DB ? "ra_sid" : `ra_sid@${k}`; };
const enc = new TextEncoder();
const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
const derive = async (pw: string, salt: string) => hex(await scrypt(enc.encode(pw), enc.encode(salt), 16384, 8, 1, 64));
// scrypt exactly like the computer version, so computer backups open with the same password
export async function hashPassword(pw: string) {
  const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
  return `${salt}:${await derive(pw, salt)}`;
}
export async function verifyPassword(pw: string, stored: string) {
  // school-linked accounts: cloud|<uuid>|<email>|<salt:hash>
  if (stored.startsWith("cloud|")) stored = stored.split("|")[3] ?? "";
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  return (await derive(pw, salt)) === hash;
}
function store() { try { return window.localStorage; } catch { return null; } }
export async function createSession(userId: number) {
  const id = hex(crypto.getRandomValues(new Uint8Array(32)));
  const expires = new Date(Date.now() + 90 * 864e5);
  run("DELETE FROM sessions WHERE expires_at < ?", new Date().toISOString());
  run("INSERT INTO sessions (id, user_id, expires_at) VALUES (?, ?, ?)", id, userId, expires.toISOString());
  run("UPDATE users SET last_login = datetime('now') WHERE id = ?", userId);
  store()?.setItem(sidKey(), id);
}
export async function destroySession() {
  const sid = store()?.getItem(sidKey());
  if (sid) run("DELETE FROM sessions WHERE id = ?", sid);
  store()?.removeItem(sidKey());
}
export function currentUser(): User | null {
  const sid = store()?.getItem(sidKey());
  if (!sid) return null;
  const u = get<User & { expires_at: string }>(
    `SELECT u.id, u.name, u.username, u.role, u.teacher_id, s.expires_at
       FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.id = ? AND u.active = 1`, sid);
  if (!u || u.expires_at < new Date().toISOString()) return null;
  return { id: u.id, name: u.name, username: u.username, role: u.role, teacher_id: u.teacher_id };
}
/** Use in pages and actions. Redirects to /login or / when not allowed. */
export function requireUser(perm?: string): User {
  const u = currentUser();
  if (!u) redirect("/login");
  if (perm && !can(u, perm)) redirect("/?denied=1");
  return u;
}
