import { scrypt } from "scrypt-js";
import { redirect } from "next/navigation";
import { get, run } from "./db";

export type Role = "owner" | "accountant" | "cashier";
export type User = { id: number; store_id: number; name: string; username: string; role: Role };

export const ROLE_LABELS: Record<Role, string> = { owner: "صاحب المحل", accountant: "محاسب", cashier: "كاشير" };

export const PERMISSIONS: Record<string, Role[]> = {
  dashboard: ["owner", "accountant", "cashier"],
  pos: ["owner", "accountant", "cashier"],
  sales: ["owner", "accountant", "cashier"],
  returns: ["owner", "accountant", "cashier"],
  customers: ["owner", "accountant", "cashier"],
  products: ["owner", "accountant", "cashier"],
  products_edit: ["owner", "accountant"],
  stock_adjust: ["owner", "accountant"],
  see_cost: ["owner", "accountant"],
  purchases: ["owner", "accountant"],
  suppliers: ["owner", "accountant"],
  expenses: ["owner", "accountant"],
  shifts_all: ["owner", "accountant"],
  reports: ["owner", "accountant"],
  users: ["owner"],
  settings: ["owner"],
  delete_docs: ["owner"],
};

export function can(u: User | null, perm: string): boolean {
  return !!u && (PERMISSIONS[perm] ?? ["owner"]).includes(u.role);
}

const KEY = "store_sid";
const enc = new TextEncoder();
const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
const derive = async (pw: string, salt: string) => hex(await scrypt(enc.encode(pw), enc.encode(salt), 16384, 8, 1, 64));
// scrypt exactly like the computer version, so computer backups open with the same password
export async function hashPassword(pw: string) {
  const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
  return `${salt}:${await derive(pw, salt)}`;
}
export async function verifyPassword(pw: string, stored: string) {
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
  store()?.setItem(KEY, id);
}
export async function destroySession() {
  const sid = store()?.getItem(KEY);
  if (sid) run("DELETE FROM sessions WHERE id = ?", sid);
  store()?.removeItem(KEY);
}
export function currentUser(): User | null {
  const sid = store()?.getItem(KEY);
  if (!sid) return null;
  const u = get<User & { expires_at: string }>(
    `SELECT u.id, u.store_id, u.name, u.username, u.role, s.expires_at FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.id = ? AND u.active = 1`, sid);
  if (!u || u.expires_at < new Date().toISOString()) return null;
  return { id: u.id, store_id: u.store_id, name: u.name, username: u.username, role: u.role };
}
export function requireUser(perm?: string): User {
  const u = currentUser();
  if (!u) redirect("/login");
  if (perm && !can(u, perm)) redirect("/?denied=1");
  return u;
}
