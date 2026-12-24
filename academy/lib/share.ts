// Teacher devices and parents' links, on the same encrypted storage as the live sync (/api/sync).
//
// - A teacher gets his own code (not the academy's sync code). His phone receives ONLY his circles:
//   his students (without phones or fees), his reports and exams. What he writes (reports, exams) is
//   sent back and taken in by the managers' devices.
// - A parent gets a link with a code after "#" (never sent to the server). It shows the monthly
//   report of one student only.
// Everything is encrypted on the device with the code; the server only keeps unreadable bytes.
//
// Each code has two storage spaces: "down" (managers → teacher/parent: one copy, replaced each time)
// and "up" (teacher → managers: numbered entries, never changed).

/* eslint-disable @typescript-eslint/no-explicit-any */
import { all, get, getSettings, logActivity, run, tx } from "./db";
import { db, saveNow } from "./sqlite";
import { monthlyReport, type MonthReport } from "./report";
import { studentProgress } from "./progress";
import { INVOICE_SELECT } from "./finance";
import { shiftMonth, thisMonth } from "./utils";

const API = "/api/sync";
const A = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const normCode = (c: string) => c.toUpperCase().replace(/[^A-Z0-9]/g, "");
export const prettyCode = (c: string) => normCode(c).replace(/(.{4})(?=.)/g, "$1-");
export function newShareCode() {
  const r = crypto.getRandomValues(new Uint8Array(16));
  return [...r].map((x) => A[x % 32]).join("");
}

/* ---------------- keys, encryption ---------------- */
type Keys = { key: CryptoKey; down: string; up: string };
const keyCache = new Map<string, Promise<Keys>>();
function keys(code: string): Promise<Keys> {
  const c = normCode(code);
  let p = keyCache.get(c);
  if (!p) {
    p = (async () => {
      const enc = new TextEncoder();
      const raw = await crypto.subtle.importKey("raw", enc.encode(c), "PBKDF2", false, ["deriveKey"]);
      const key = await crypto.subtle.deriveKey({ name: "PBKDF2", salt: enc.encode("rahman-share/academy"), iterations: 150000, hash: "SHA-256" },
        raw, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
      const space = async (dir: string) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(`share/academy/${dir}/${c}`)))]
        .slice(0, 16).map((b) => b.toString(16).padStart(2, "0")).join("");
      return { key, down: await space("down"), up: await space("up") };
    })();
    keyCache.set(c, p);
  }
  return p;
}
async function pipe(data: Uint8Array, t: CompressionStream | DecompressionStream) {
  return new Uint8Array(await new Response(new Blob([data as BlobPart]).stream().pipeThrough(t)).arrayBuffer());
}
async function seal(code: string, obj: unknown): Promise<Uint8Array> {
  const { key } = await keys(code);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, await pipe(new TextEncoder().encode(JSON.stringify(obj)), new CompressionStream("gzip"))));
  const out = new Uint8Array(12 + ct.length);
  out.set(iv);
  out.set(ct, 12);
  return out;
}
async function unseal<T>(code: string, data: Uint8Array): Promise<T> {
  const { key } = await keys(code);
  const pt = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: data.slice(0, 12) }, key, data.slice(12)));
  return JSON.parse(new TextDecoder().decode(await pipe(pt, new DecompressionStream("gzip"))));
}
const b64d = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function call(space: string, op: string, params: Record<string, string | number> = {}, body?: Uint8Array, method = body ? "POST" : "GET") {
  const u = new URL(API, location.origin);
  u.searchParams.set("op", op);
  u.searchParams.set("s", space);
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, String(v));
  return fetch(u, { method, body: body as BodyInit | undefined, cache: "no-store", headers: body ? { "Content-Type": "application/octet-stream" } : undefined });
}

/** the stored copy for teacher/parent (null if none yet) */
export async function readDown<T>(code: string): Promise<{ n: number; data: T } | null> {
  const k = await keys(code);
  const r = await call(k.down, "snap");
  if (r.status === 404) return null;
  if (!r.ok) throw new Error("تعذّر الاتصال بالخادم (" + r.status + ")");
  const n = Number(r.headers.get("x-n") ?? 0);
  try {
    return { n, data: await unseal<T>(code, new Uint8Array(await r.arrayBuffer())) };
  } catch {
    throw new Error("الرمز غير صحيح");
  }
}
async function downHead(code: string): Promise<number> {
  const k = await keys(code);
  const r = await call(k.down, "pull", { since: 1e12 });
  if (!r.ok) throw new Error("pull " + r.status);
  return Number(((await r.json()) as { snap: number }).snap);
}
async function writeDown(code: string, data: unknown) {
  const k = await keys(code);
  const n = Math.floor(Date.now() / 1000);
  const r = await call(k.down, "snap", { n }, await seal(code, data), "PUT");
  if (!r.ok) throw new Error("snap " + r.status + " " + (await r.text().catch(() => "")));
}

/* ======================================================================
   Managers' side: publish copies, take in the teachers' reports
   ====================================================================== */
export type Share = { id: number; kind: "teacher" | "parent"; ref_id: number; code: string; up_since: number; active: number; created_at: string };
type Change = [string, string, Record<string, any> | null]; // table, uid, row (null = deleted)

export const TEACHER_TABLES = ["session_reports", "exams"] as const;
const STUDENT_COLS = "id, name, gender, country, timezone, birth_year, program_id, plan_id, teacher_id, status, join_date, progress, notes, circle_id, created_at";

/** students a teacher may see: his own, and those of the circles he teaches */
const teacherStudents = (tid: number) =>
  all<{ id: number }>("SELECT id FROM students WHERE teacher_id = ? OR circle_id IN (SELECT circle_id FROM circle_teachers WHERE teacher_id = ?)", tid, tid).map((r) => r.id);

/** The teacher's copy: only his circles and students, no phones and no money. */
export function teacherSnapshot(s: Share) {
  const tid = s.ref_id;
  const t = get<Record<string, any>>("SELECT id, name, gender, country, specialty, ijazah, status, join_date FROM teachers WHERE id = ?", tid);
  if (!t) return { revoked: true };
  const ids = teacherStudents(tid);
  const inS = ids.length ? ids.join(",") : "-1";
  // every report and exam needs its own uid so both sides talk about the same record
  for (const t of TEACHER_TABLES)
    if (get(`SELECT 1 FROM ${t} WHERE uid IS NULL AND student_id IN (${inS}) LIMIT 1`))
      run(`UPDATE ${t} SET uid = lower(hex(randomblob(16))) WHERE uid IS NULL AND student_id IN (${inS})`);
  const circles = all<Record<string, any>>("SELECT * FROM circles WHERE id IN (SELECT circle_id FROM circle_teachers WHERE teacher_id = ?) OR id IN (SELECT circle_id FROM students WHERE id IN (" + inS + "))", tid);
  const cIds = circles.map((c) => c.id).join(",") || "-1";
  const st = getSettings();
  return {
    v: 1,
    upTo: s.up_since,
    teacher: { ...t, phone: null, pay_type: "per_session", pay_rate: 0 },
    settings: { academy_name: st.academy_name, academy_slogan: st.academy_slogan, director: st.director, timezone: st.timezone, phone: st.phone, email: st.email },
    tables: {
      programs: all("SELECT * FROM programs"),
      teachers: all("SELECT id, name, gender, status FROM teachers WHERE id = ? OR id IN (SELECT teacher_id FROM circle_teachers WHERE circle_id IN (" + cIds + "))", tid),
      circles,
      circle_teachers: all("SELECT * FROM circle_teachers WHERE circle_id IN (" + cIds + ")"),
      students: all(`SELECT ${STUDENT_COLS} FROM students WHERE id IN (${inS})`),
      session_reports: all(`SELECT * FROM session_reports WHERE student_id IN (${inS}) AND date >= ? ORDER BY date`, shiftMonth(thisMonth(), -5) + "-01"),
      exams: all(`SELECT * FROM exams WHERE student_id IN (${inS})`),
    },
  };
}

export type ParentExam = { title: string; part: string | null; date: string; time: string | null; status: string; grade: string | null; score: number | null };
export type ParentDue = { number: string; period: string | null; description: string | null; balance: number; currency: string; due_date: string | null; overdue: number };
export type ParentCopy = { v: 1; revoked?: boolean; name: string; months: MonthReport[]; total: number; made: number; exams?: ParentExam[]; due?: ParentDue[] | null };
/** The parents' copy: this month and the two before, the exams, and what is still to be paid. */
export function parentSnapshot(s: Share): ParentCopy | { revoked: true } {
  const st = get<{ name: string }>("SELECT name FROM students WHERE id = ?", s.ref_id);
  if (!st) return { revoked: true };
  const now = thisMonth();
  const months = [now, shiftMonth(now, -1), shiftMonth(now, -2)].map((m) => monthlyReport(s.ref_id, m, true)!);
  const exams = all<ParentExam>(
    `SELECT title, part, date, time, status, grade, score FROM exams WHERE student_id = ?
       AND (status IN ('scheduled','postponed') OR date >= date('now','-90 days')) ORDER BY date DESC LIMIT 12`, s.ref_id);
  // the money is only on the devices of the manager and the accountant (null = this device cannot tell)
  const due = finOnDevice()
    ? all<ParentDue>(`SELECT number, period, description, balance, currency, due_date, overdue FROM (${INVOICE_SELECT} WHERE i.student_id = ? AND i.status IN ('unpaid','partial')) ORDER BY due_date`, s.ref_id)
    : null;
  return { v: 1, name: st.name, months, total: studentProgress(s.ref_id).total, made: Date.now(), exams, due };
}
/** whether this device holds the money (devices of administrators do not: supabase/007) */
function finOnDevice() {
  try {
    const cur = JSON.parse(localStorage.getItem("academy:cloud") || "null");
    if (!cur) return true;
    return JSON.parse(localStorage.getItem("academy:spaces") || "{}")[cur.id]?.fin !== false;
  } catch { return true; }
}

/** a report or exam written on the teacher's phone, checked before it is taken in */
function applyTeacherChange(s: Share, [tbl, uid, row]: Change, allowed: Set<number>, user: number | null) {
  if (!(TEACHER_TABLES as readonly string[]).includes(tbl) || typeof uid !== "string" || !uid) return;
  const cur = get<Record<string, any>>(`SELECT * FROM ${tbl} WHERE uid = ?`, uid);
  if (!row) {
    if (cur && allowed.has(cur.student_id) && (tbl !== "session_reports" || cur.teacher_id === s.ref_id)) {
      run(`DELETE FROM ${tbl} WHERE uid = ?`, uid);
      if (tbl === "session_reports") logActivity(user, "حذف تقرير من جهاز المعلم", tbl, cur.id, String(cur.date ?? ""));
    }
    return;
  }
  if (!allowed.has(Number(row.student_id))) return; // not one of his students
  if (cur && !allowed.has(cur.student_id)) return;
  const cols = all<{ name: string }>(`PRAGMA table_info(${tbl})`).map((c) => c.name).filter((c) => c !== "id" && c in row);
  const vals = cols.map((c) => (c === "teacher_id" && tbl === "session_reports" ? s.ref_id : row[c] ?? null));
  if (cur) run(`UPDATE ${tbl} SET ${cols.map((c) => `${c} = ?`).join(", ")} WHERE uid = ?`, ...vals, uid);
  else {
    const r = run(`INSERT INTO ${tbl} (${cols.join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`, ...vals);
    if (tbl === "session_reports") {
      const name = get<{ n: string }>("SELECT name AS n FROM students WHERE id = ?", row.student_id)?.n ?? "";
      logActivity(user, `تقرير حصة من جهاز المعلم: ${name}`, tbl, Number(r.lastInsertRowid), [row.memorization && `حفظ: ${row.memorization}`, row.revision && `مراجعة: ${row.revision}`].filter(Boolean).join(" · ") || null);
    }
  }
}

/** take in what a teacher sent since last time */
async function pullTeacher(s: Share): Promise<boolean> {
  const k = await keys(s.code);
  let since = s.up_since, changed = false;
  for (let guard = 0; guard < 20; guard++) {
    const r = await call(k.up, "pull", { since });
    if (!r.ok) throw new Error("pull " + r.status);
    const j = (await r.json()) as { entries: { n: number; d: string }[]; more: boolean };
    if (!j.entries.length) break;
    const allowed = new Set(teacherStudents(s.ref_id));
    const user = get<{ id: number }>("SELECT id FROM users WHERE teacher_id = ? ORDER BY id LIMIT 1", s.ref_id)?.id ?? null;
    for (const e of j.entries) {
      if (e.n !== since + 1) break;
      try {
        const msg = await unseal<{ ch: Change[] }>(s.code, b64d(e.d));
        tx(() => { for (const c of msg.ch ?? []) applyTeacherChange(s, c, allowed, user); });
        changed = true;
      } catch (err) {
        console.warn("share: entry skipped", e.n, err);
      }
      since = e.n;
    }
    if (!j.more) break;
  }
  if (since > s.up_since) {
    run("UPDATE shares SET up_since = ? WHERE id = ? AND up_since < ?", since, s.id, since);
    s.up_since = since;
  }
  return changed;
}

/** two managers' devices may take in the same report: keep one */
function dedupe() {
  for (const t of TEACHER_TABLES) {
    const d = get<{ c: number }>(`SELECT COUNT(*) AS c FROM ${t} WHERE uid IS NOT NULL AND id NOT IN (SELECT MIN(id) FROM ${t} WHERE uid IS NOT NULL GROUP BY uid)`)!.c;
    if (d) run(`DELETE FROM ${t} WHERE uid IS NOT NULL AND id NOT IN (SELECT MIN(id) FROM ${t} WHERE uid IS NOT NULL GROUP BY uid)`);
  }
}

async function digest(obj: unknown) {
  const h = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(obj))));
  return [...h.slice(0, 12)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
const PUB = (code: string) => `academy:share-pub:${code}`;

/** publish one share now (also used right after making or stopping it) */
export async function publishShare(s: Share, force = false) {
  const data: Record<string, unknown> = !s.active ? { revoked: true } : s.kind === "teacher" ? teacherSnapshot(s) : parentSnapshot(s);
  if (data.due === null) {
    // this device has no money: keep what the manager's device put in the copy
    const h0 = await digest({ ...data, made: 0 });
    if (!force && localStorage.getItem(PUB(s.code)) === h0) return false;
    const old = await readDown<ParentCopy>(s.code).catch(() => null);
    data.due = old?.data?.due ?? null;
    await writeDown(s.code, data);
    localStorage.setItem(PUB(s.code), h0);
    return true;
  }
  // the copy itself without the time it was made decides whether anything changed
  const h = await digest({ ...(data as Record<string, unknown>), made: 0 });
  if (!force && localStorage.getItem(PUB(s.code)) === h) return false;
  await writeDown(s.code, data);
  localStorage.setItem(PUB(s.code), h);
  return true;
}

let bridgeBusy = false;
let bridgeTimer: ReturnType<typeof setTimeout> | null = null;
export type BridgeState = { last: number; error?: string };
export const bridgeState: BridgeState = { last: 0 };

/** one round on a manager's device: take in teachers' reports, then publish changed copies */
export async function bridgeNow() {
  if (bridgeBusy || teacherMode()) return;
  const shares = all<Share>("SELECT * FROM shares");
  if (!shares.length) return;
  bridgeBusy = true;
  try {
    dedupe();
    for (const s of shares.filter((x) => x.kind === "teacher" && x.active)) await pullTeacher(s);
    for (const s of shares) {
      if (!s.active && localStorage.getItem(PUB(s.code)) === "revoked") continue;
      await publishShare(s);
      if (!s.active) localStorage.setItem(PUB(s.code), "revoked");
    }
    await saveNow();
    bridgeState.last = Date.now();
    bridgeState.error = undefined;
  } catch (e) {
    bridgeState.error = String((e as Error)?.message ?? e);
  } finally {
    bridgeBusy = false;
  }
}
export function startShareBridge() {
  if (teacherMode()) return;
  const loop = () => {
    void bridgeNow();
    bridgeTimer = setTimeout(loop, document.visibilityState === "hidden" ? 180000 : 45000);
  };
  if (bridgeTimer) clearTimeout(bridgeTimer);
  bridgeTimer = setTimeout(loop, 3000);
  document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && void bridgeNow());
}

/** make (or return the existing) code for a teacher or a student's parents */
export async function createShare(kind: "teacher" | "parent", refId: number, userId: number | null): Promise<Share> {
  const old = get<Share>("SELECT * FROM shares WHERE kind = ? AND ref_id = ? AND active = 1", kind, refId);
  if (old) return old;
  const code = newShareCode();
  const r = run("INSERT INTO shares (kind, ref_id, code) VALUES (?, ?, ?)", kind, refId, code);
  const s = get<Share>("SELECT * FROM shares WHERE id = ?", Number(r.lastInsertRowid))!;
  const name = kind === "teacher" ? get<{ n: string }>("SELECT name AS n FROM teachers WHERE id = ?", refId)?.n : get<{ n: string }>("SELECT name AS n FROM students WHERE id = ?", refId)?.n;
  logActivity(userId, kind === "teacher" ? `إنشاء رمز جهاز المعلم: ${name}` : `إنشاء رابط ولي الأمر: ${name}`, "shares", s.id);
  await publishShare(s, true);
  return s;
}
export async function stopShare(id: number, userId: number | null) {
  const s = get<Share>("SELECT * FROM shares WHERE id = ?", id);
  if (!s) return;
  run("UPDATE shares SET active = 0 WHERE id = ?", id);
  logActivity(userId, s.kind === "teacher" ? "إيقاف رمز جهاز المعلم" : "إيقاف رابط ولي الأمر", "shares", id);
  try {
    await publishShare({ ...s, active: 0 }, true);
    localStorage.setItem(PUB(s.code), "revoked");
  } catch {
    /* sent on the next round */
  }
}
export const shareLink = (s: Pick<Share, "kind" | "code">) => `${location.origin}/${s.kind === "teacher" ? "teacher" : "parent"}/#${prettyCode(s.code)}`;

/* ======================================================================
   Teacher's phone
   ====================================================================== */
const TKEY = "academy:teacher";
export const teacherCode = () => { try { return localStorage.getItem(TKEY); } catch { return null; } };
export const teacherMode = () => !!teacherCode();

type TSnap = ReturnType<typeof teacherSnapshot> & { revoked?: boolean };
const LOADED = "academy:teacher-n";

function ensureLocal() {
  db().exec(`CREATE TABLE IF NOT EXISTS main._share_out (seq INTEGER PRIMARY KEY AUTOINCREMENT, tbl TEXT NOT NULL, uid TEXT NOT NULL);
             CREATE TABLE IF NOT EXISTS main._share_sent (n INTEGER PRIMARY KEY, ch TEXT NOT NULL);
             CREATE TABLE IF NOT EXISTS main._share_pending (seq INTEGER PRIMARY KEY AUTOINCREMENT, ch TEXT NOT NULL)`);
}
function installTeacherTriggers() {
  ensureLocal();
  for (const t of TEACHER_TABLES) {
    db().exec(`DROP TRIGGER IF EXISTS temp._share_i_${t}; DROP TRIGGER IF EXISTS temp._share_u_${t}; DROP TRIGGER IF EXISTS temp._share_d_${t};
      CREATE TEMP TRIGGER _share_i_${t} AFTER INSERT ON main.${t} WHEN NEW.uid IS NOT NULL BEGIN INSERT INTO _share_out (tbl, uid) VALUES ('${t}', NEW.uid); END;
      CREATE TEMP TRIGGER _share_u_${t} AFTER UPDATE ON main.${t} WHEN NEW.uid IS NOT NULL BEGIN INSERT INTO _share_out (tbl, uid) VALUES ('${t}', NEW.uid); END;
      CREATE TEMP TRIGGER _share_d_${t} AFTER DELETE ON main.${t} WHEN OLD.uid IS NOT NULL BEGIN INSERT INTO _share_out (tbl, uid) VALUES ('${t}', OLD.uid); END;`);
  }
}
function dropTeacherTriggers() {
  for (const t of TEACHER_TABLES) db().exec(`DROP TRIGGER IF EXISTS temp._share_i_${t}; DROP TRIGGER IF EXISTS temp._share_u_${t}; DROP TRIGGER IF EXISTS temp._share_d_${t};`);
}

/** put a change from this phone on top of the managers' copy (until they have taken it in) */
function replay(ch: Change[]) {
  for (const [tbl, uid, row] of ch) {
    if (!(TEACHER_TABLES as readonly string[]).includes(tbl)) continue;
    if (!row) { db().run(`DELETE FROM ${tbl} WHERE uid = ?`, [uid]); continue; }
    const cols = all<{ name: string }>(`PRAGMA table_info(${tbl})`).map((c) => c.name).filter((c) => c !== "id" && c in row);
    const cur = get<{ id: number }>(`SELECT id FROM ${tbl} WHERE uid = ?`, uid);
    if (cur) db().run(`UPDATE ${tbl} SET ${cols.map((c) => `${c} = ?`).join(", ")} WHERE id = ?`, [...cols.map((c) => row[c] ?? null), cur.id]);
    else db().run(`INSERT INTO ${tbl} (${cols.join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`, cols.map((c) => row[c] ?? null));
  }
}

const WIPE = ["session_reports", "exams", "certificates", "payments", "invoices", "expenses", "students", "circle_teachers", "circles", "teachers", "programs", "plans", "activity_log", "shares"];

/** replace the teacher phone's data with the managers' copy, keeping what was not taken in yet */
function loadTeacherCopy(snap: TSnap, n: number) {
  ensureLocal();
  const d = db();
  dropTeacherTriggers();
  d.exec("PRAGMA foreign_keys = OFF");
  d.exec("BEGIN");
  try {
    for (const t of WIPE) d.exec(`DELETE FROM ${t}`);
    const tables = snap.tables as Record<string, Record<string, any>[]>;
    for (const [t, rows] of Object.entries(tables)) {
      const have = new Set(all<{ name: string }>(`PRAGMA table_info(${t})`).map((c) => c.name));
      for (const row of rows) {
        const cols = Object.keys(row).filter((c) => have.has(c));
        d.run(`INSERT OR REPLACE INTO ${t} (${cols.join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`, cols.map((c) => row[c] ?? null));
      }
    }
    for (const [k, v] of Object.entries(snap.settings ?? {})) d.run("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", [k, String(v ?? "")]);
    // the teacher's own account on this phone (opens without a password: the code is the key)
    const t = snap.teacher as unknown as { id: number; name: string };
    d.run("DELETE FROM users WHERE username <> 'teacher'");
    if (get("SELECT 1 FROM users WHERE username = 'teacher'")) d.run("UPDATE users SET name = ?, role = 'teacher', teacher_id = ?, active = 1 WHERE username = 'teacher'", [t.name, t.id]);
    else d.run("INSERT INTO users (name, username, password_hash, role, teacher_id) VALUES (?, 'teacher', '!', 'teacher', ?)", [t.name, t.id]);
    // what this phone sent that the managers have not taken in yet, then what was not sent at all
    d.run("DELETE FROM _share_sent WHERE n <= ?", [Number(snap.upTo ?? 0)]);
    for (const r of all<{ ch: string }>("SELECT ch FROM _share_sent ORDER BY n")) replay(JSON.parse(r.ch));
    for (const r of all<{ ch: string }>("SELECT ch FROM _share_pending ORDER BY seq")) replay(JSON.parse(r.ch));
    d.exec("COMMIT");
  } catch (e) {
    try { d.exec("ROLLBACK"); } catch {}
    throw e;
  } finally {
    d.exec("PRAGMA foreign_keys = ON");
    installTeacherTriggers();
  }
  localStorage.setItem(LOADED, String(n));
}

/** collect this phone's changes as full rows (kept until sent, so a reload never loses them) */
function collectPending() {
  ensureLocal();
  const out = all<{ seq: number; tbl: string; uid: string }>("SELECT seq, tbl, uid FROM _share_out ORDER BY seq");
  if (!out.length) return;
  const maxSeq = out[out.length - 1].seq;
  const last = new Map<string, { tbl: string; uid: string }>();
  for (const o of out) { last.delete(o.tbl + "|" + o.uid); last.set(o.tbl + "|" + o.uid, o); }
  const ch: Change[] = [...last.values()].map((o) => [o.tbl, o.uid, get<Record<string, any>>(`SELECT * FROM ${o.tbl} WHERE uid = ?`, o.uid) ?? null]);
  db().run("INSERT INTO _share_pending (ch) VALUES (?)", [JSON.stringify(ch)]);
  db().run("DELETE FROM _share_out WHERE seq <= ?", [maxSeq]);
}

async function sendPending(code: string) {
  ensureLocal();
  const k = await keys(code);
  for (const p of all<{ seq: number; ch: string }>("SELECT seq, ch FROM _share_pending ORDER BY seq")) {
    for (let tries = 0; tries < 6; tries++) {
      const h = await call(k.up, "pull", { since: 1e12 });
      if (!h.ok) throw new Error("pull " + h.status);
      const head = Number(((await h.json()) as { head: number }).head);
      const r = await call(k.up, "push", { since: head }, await seal(code, { ch: JSON.parse(p.ch) }));
      if (r.status === 409) continue;
      if (!r.ok) throw new Error("push " + r.status);
      const n = ((await r.json()) as { n: number }).n;
      db().run("INSERT OR REPLACE INTO _share_sent (n, ch) VALUES (?, ?)", [n, p.ch]);
      db().run("DELETE FROM _share_pending WHERE seq = ?", [p.seq]);
      break;
    }
  }
}

export type TeacherStatus = { state: "ok" | "syncing" | "offline" | "error" | "revoked"; last: number; pending: number; error?: string; version: number };
export const teacherStatus: TeacherStatus = { state: "syncing", last: 0, pending: 0, version: 0 };
const tSubs = new Set<() => void>();
export const subscribeTeacher = (f: () => void) => { tSubs.add(f); return () => { tSubs.delete(f); }; };
const tSet = (p: Partial<TeacherStatus>) => { Object.assign(teacherStatus, p); tSubs.forEach((f) => f()); };

let tBusy = false;
let acctAt = 0;
/** a teacher signed in with his account: follow what the server says about him (true = this round stops) */
async function accountGone(code: string, now = false): Promise<boolean> {
  const ta = await import("./teacherAccount");
  if (!ta.teacherByAccount() || (!now && Date.now() - acctAt < 300000)) return false;
  acctAt = Date.now();
  const r = await ta.checkAccount(code);
  if (r === "keep") return false;
  if (r === "gone") {
    await leaveTeacherMode();
    tSet({ state: "revoked" });
    location.href = "/login/?revoked=1";
    return true;
  }
  // a new link from the manager: move to it, keeping what was not sent yet is not possible across codes
  await sendPending(code).catch(() => {});
  const got = await readDown<TSnap>(r.code);
  if (!got || got.data.revoked) return false;
  localStorage.setItem(TKEY, r.code);
  localStorage.removeItem(LOADED);
  ensureLocal();
  db().exec("DELETE FROM _share_sent; DELETE FROM _share_pending;");
  loadTeacherCopy(got.data, got.n);
  await saveNow();
  tSet({ version: teacherStatus.version + 1 });
  return true;
}
/** one round on the teacher's phone: send his reports, then fetch the newest copy */
export async function teacherRound() {
  const code = teacherCode();
  if (!code || tBusy) return;
  tBusy = true;
  try {
    collectPending();
    await saveNow();
    await sendPending(code);
    if (await accountGone(code)) return;
    const snapN = await downHead(code);
    if (snapN > Number(localStorage.getItem(LOADED) ?? 0) || all("SELECT 1 FROM _share_sent LIMIT 1").length) {
      const got = await readDown<TSnap>(code);
      if (got?.data.revoked) {
        if (await accountGone(code, true)) return;
        await leaveTeacherMode();
        tSet({ state: "revoked" });
        location.href = "/teacher/?revoked=1";
        return;
      }
      if (got && got.n > Number(localStorage.getItem(LOADED) ?? 0)) {
        collectPending();
        loadTeacherCopy(got.data, got.n);
        tSet({ version: teacherStatus.version + 1 });
      }
    }
    await saveNow();
    tSet({ state: "ok", last: Date.now(), pending: all("SELECT 1 FROM _share_pending").length, error: undefined });
  } catch (e) {
    const m = String((e as Error)?.message ?? e);
    tSet({ state: navigator.onLine === false || /fetch|network|Failed/i.test(m) ? "offline" : "error", error: m });
  } finally {
    tBusy = false;
  }
}
let tTimer: ReturnType<typeof setTimeout> | null = null;
export function startTeacher() {
  installTeacherTriggers();
  const loop = () => {
    void teacherRound();
    tTimer = setTimeout(loop, document.visibilityState === "hidden" ? 120000 : 30000);
  };
  if (tTimer) clearTimeout(tTimer);
  loop();
  document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && void teacherRound());
  window.addEventListener("online", () => void teacherRound());
}
/** the database was reopened or replaced: temp triggers are gone, put them back */
export function teacherReopened() {
  if (teacherMode()) installTeacherTriggers();
}
/** a change on this phone: send it soon */
export function teacherChanged() {
  if (!teacherMode()) return;
  if (tTimer) clearTimeout(tTimer);
  tTimer = setTimeout(() => { void teacherRound(); startTeacherLoopOnly(); }, 800);
}
function startTeacherLoopOnly() {
  if (tTimer) clearTimeout(tTimer);
  tTimer = setTimeout(function l() { void teacherRound(); tTimer = setTimeout(l, 30000); }, 30000);
}

/** turn this phone into the teacher's phone (its data is replaced by his circles) */
export async function joinTeacher(code: string) {
  const c = normCode(code);
  if (c.length !== 16) throw new Error("الرمز يتكون من 16 حرفاً ورقماً");
  const got = await readDown<TSnap>(c);
  if (!got) throw new Error("لا يوجد رمز بهذا الاسم — تأكد من الرمز أو اطلب من المدير رمزاً جديداً");
  if (got.data.revoked) throw new Error("أُوقف هذا الرمز. اطلب من المدير رمزاً جديداً");
  ensureLocal();
  db().exec("DELETE FROM _share_out; DELETE FROM _share_sent; DELETE FROM _share_pending;");
  localStorage.setItem(TKEY, c);
  localStorage.removeItem(LOADED);
  loadTeacherCopy(got.data, got.n);
  await saveNow();
  const uid = get<{ id: number }>("SELECT id FROM users WHERE username = 'teacher'")!.id;
  return uid;
}
export async function leaveTeacherMode() {
  localStorage.removeItem(TKEY);
  localStorage.removeItem("academy:teacher-acct");
  localStorage.removeItem(LOADED);
  const { wipeAll } = await import("./sqlite");
  await wipeAll();
}
