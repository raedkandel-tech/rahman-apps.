// Login on the phone. Passwords use scrypt exactly like the computer version,
// so a backup made on the computer opens here with the same password.
import { scrypt } from "scrypt-js";
import { redirect } from "next/navigation";
import { get, run } from "./db";

export type User = { id: number; name: string; username: string };
const KEY = "fin_sid";
const enc = new TextEncoder();
const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
const derive = async (pw: string, salt: string) => hex(await scrypt(enc.encode(pw), enc.encode(salt), 16384, 8, 1, 64));

export async function hashPassword(pw: string) {
  const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
  return `${salt}:${await derive(pw, salt)}`;
}
export async function verifyPassword(pw: string, stored: string) {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  return (await derive(pw, salt)) === hash;
}
const randomId = () => hex(crypto.getRandomValues(new Uint8Array(32)));
function store() { try { return window.localStorage; } catch { return null; } }

export async function createSession(userId: number) {
  const id = randomId();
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
  const u = get<User & { expires_at: string }>("SELECT u.id, u.name, u.username, s.expires_at FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.id = ?", sid);
  if (!u || u.expires_at < new Date().toISOString()) return null;
  return { id: u.id, name: u.name, username: u.username };
}
export function requireUser(): User {
  const u = currentUser();
  if (!u) redirect("/login");
  return u;
}
