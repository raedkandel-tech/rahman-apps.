// The device copy of a school account (one per center database on this device).
import { get, run } from "./db";
import { hashPassword } from "./auth";
import { localRoleFor, makeCloudHash, parseCloudHash, type CloudLogin } from "./cloud";

/** Creates or refreshes the device copy of a school account and returns its local id. */
export async function linkLocal(r: Extract<CloudLogin, { ok: true }>, username: string, password: string | null): Promise<number> {
  const linkedRow = get<{ id: number; password_hash: string }>("SELECT id, password_hash FROM users WHERE password_hash LIKE ?", `cloud|${r.id}|%`);
  // Google: keep the password already saved on this device (for opening offline), if any
  const localPart = password ? await hashPassword(password) : linkedRow ? parseCloudHash(linkedRow.password_hash).local : "";
  const hash = makeCloudHash(r.id, linkedRow && !password ? parseCloudHash(linkedRow.password_hash).email : r.email, localPart);
  const role = localRoleFor(r.roles, r.isFounder);
  const linked = get<{ id: number }>("SELECT id FROM users WHERE password_hash LIKE ?", `cloud|${r.id}|%`);
  if (linked) {
    run("UPDATE users SET name = ?, role = ?, password_hash = ?, active = 1 WHERE id = ?", r.name, role, hash, linked.id);
    return linked.id;
  }
  let uname = username;
  if (get("SELECT 1 FROM users WHERE lower(username) = ?", uname)) uname = r.email;
  if (get("SELECT 1 FROM users WHERE lower(username) = ?", uname)) uname = `${r.email}#${r.id.slice(0, 4)}`;
  const ins = run("INSERT INTO users (name, username, password_hash, role) VALUES (?, ?, ?, ?)", r.name, uname, hash, role);
  return Number(ins.lastInsertRowid);
}

