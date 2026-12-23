// Cloudflare: serves the built app (out/) and the live sync storage at /api/sync.
// Same protocol as the old Netlify function (netlify/functions/sync.mts). Each sync code ("space")
// lives in its own Durable Object (strongly consistent, SQLite storage). The data is encrypted on
// the devices with the sync code; this worker cannot read it.
// On first use of a space, its data is copied once from the old Netlify site (env.OLD), so devices
// that synced there keep their data. This file is the same in all the apps.
import { DurableObject } from "cloudflare:workers";

const MAX = 5_500_000;
const PART = 1_000_000; // SQLite rows hold at most 2 MB, so big blobs are kept in parts
const json = (b, status = 200) => new Response(JSON.stringify(b), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
const b64 = (u8) => {
  let s = "";
  for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
  return btoa(s);
};
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export class SyncSpace extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v INTEGER);
      CREATE TABLE IF NOT EXISTS entry (n INTEGER, p INTEGER, d BLOB, PRIMARY KEY (n, p));
      CREATE TABLE IF NOT EXISTS snap (p INTEGER PRIMARY KEY, d BLOB);`);
  }
  get(k, def) {
    const r = this.sql.exec("SELECT v FROM meta WHERE k = ?", k).toArray();
    return r.length ? r[0].v : def;
  }
  put(k, v) {
    this.sql.exec("INSERT INTO meta (k, v) VALUES (?, ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v", k, v);
  }
  has(n) {
    return this.sql.exec("SELECT 1 FROM entry WHERE n = ? LIMIT 1", n).toArray().length > 0;
  }
  read(table, where, ...args) {
    const rows = this.sql.exec(`SELECT d FROM ${table} WHERE ${where} ORDER BY p`, ...args).toArray();
    if (!rows.length) return null;
    const parts = rows.map((r) => new Uint8Array(r.d));
    const out = new Uint8Array(parts.reduce((a, p) => a + p.length, 0));
    let o = 0;
    for (const p of parts) out.set(p, (o += p.length) - p.length);
    return out;
  }
  write(table, n, u8) {
    for (let p = 0, i = 0; i < u8.length || p === 0; p++, i += PART) {
      const d = u8.subarray(i, i + PART);
      if (table === "entry") this.sql.exec("INSERT INTO entry (n, p, d) VALUES (?, ?, ?)", n, p, d);
      else this.sql.exec("INSERT INTO snap (p, d) VALUES (?, ?)", p, d);
    }
  }
  setSnap(n, u8) {
    this.ctx.storage.transactionSync(() => {
      this.sql.exec("DELETE FROM snap");
      this.write("snap", 0, u8);
      this.put("snap", n);
      this.put("head", Math.max(this.get("head", 0), n));
    });
  }
  addEntry(n, u8) {
    this.ctx.storage.transactionSync(() => {
      this.write("entry", n, u8);
      if (this.get("head", 0) < n) this.put("head", n);
    });
  }

  // copy this space from the old Netlify site, a few requests at a time; returns true when done
  async migrate(s) {
    if (this.get("migrated", 0) || !this.env.OLD) return true;
    const api = `${this.env.OLD}/api/sync?s=${s}`;
    try {
      if (!this.get("mig_snap", 0)) {
        const r = await fetch(`${api}&op=snap`);
        if (r.ok) this.setSnap(Number(r.headers.get("X-N")) || 0, new Uint8Array(await r.arrayBuffer()));
        else if (r.status !== 404) return false;
        this.put("mig_snap", 1);
      }
      for (let i = 0; i < 25; i++) {
        const since = this.get("mig_n", 0);
        const r = await fetch(`${api}&op=pull&since=${since}`);
        if (!r.ok) return false;
        const j = await r.json();
        for (const e of j.entries) if (!this.has(e.n)) this.addEntry(e.n, unb64(e.d));
        const last = j.entries.length ? j.entries[j.entries.length - 1].n : since;
        this.put("mig_n", last);
        if (!j.entries.length || (!j.more && last >= j.head)) {
          this.put("migrated", 1);
          return true;
        }
      }
    } catch {
      return false;
    }
    return false;
  }

  async fetch(req) {
    const url = new URL(req.url);
    const s = url.searchParams.get("s");
    const op = url.searchParams.get("op");
    if (!(await this.migrate(s))) return json({ error: "جارٍ نقل البيانات، حاول بعد قليل" }, 503);
    const head = () => ({ n: this.get("head", 0), snap: this.get("snap", -1) });

    if (req.method === "GET" && op === "pull") {
      const since = Math.max(0, Number(url.searchParams.get("since")) || 0);
      const h = head();
      const entries = [];
      for (let n = since + 1; n <= h.n && entries.length < 100; n++) {
        const d = this.read("entry", "n = ?", n);
        if (!d) break;
        entries.push({ n, d: b64(d) });
      }
      const last = entries.length ? entries[entries.length - 1].n : since;
      return json({ entries, head: h.n, snap: h.snap, more: last < h.n });
    }
    if (req.method === "POST" && op === "push") {
      const since = Number(url.searchParams.get("since"));
      if (!Number.isInteger(since) || since < 0) return json({ error: "bad since" }, 400);
      const body = new Uint8Array(await req.arrayBuffer());
      if (!body.byteLength || body.byteLength > MAX) return json({ error: "size" }, 413);
      if ((since > 0 && !this.has(since)) || this.has(since + 1)) return json({ error: "behind", head: head().n }, 409);
      this.addEntry(since + 1, body);
      return json({ n: since + 1 });
    }
    if (req.method === "PUT" && op === "snap") {
      const n = Number(url.searchParams.get("n"));
      const body = new Uint8Array(await req.arrayBuffer());
      if (!Number.isInteger(n) || n < 0) return json({ error: "bad n" }, 400);
      if (!body.byteLength || body.byteLength > MAX) return json({ error: "البيانات أكبر من الحد المسموح للمزامنة" }, 413);
      if (n < head().snap) return json({ ok: true, skipped: true });
      this.setSnap(n, body);
      return json({ ok: true });
    }
    if (req.method === "GET" && op === "snap") {
      const d = this.read("snap", "1");
      if (!d) return json({ error: "none" }, 404);
      return new Response(d, { headers: { "Content-Type": "application/octet-stream", "Cache-Control": "no-store", "X-N": String(head().snap) } });
    }
    return json({ error: "bad request" }, 400);
  }
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname === "/api/sync") {
      const s = url.searchParams.get("s") ?? "";
      if (!/^[a-f0-9]{32}$/.test(s)) return json({ error: "bad space" }, 400);
      return env.SYNC.get(env.SYNC.idFromName(s)).fetch(req);
    }
    return env.ASSETS.fetch(req);
  },
};
