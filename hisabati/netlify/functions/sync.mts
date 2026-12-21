// Live sync storage (Netlify Function + Netlify Blobs).
// Keeps, for each sync code, a numbered list of encrypted entries plus one encrypted full copy.
// The data is encrypted on the devices with the sync code; this function cannot read it.
import { getStore } from "@netlify/blobs";

const MAX = 5_500_000; // Netlify accepts about 6 MB per request
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
const b64 = (a: ArrayBuffer) => Buffer.from(a).toString("base64");

export default async (req: Request) => {
  const url = new URL(req.url);
  const s = url.searchParams.get("s") ?? "";
  const op = url.searchParams.get("op");
  if (!/^[a-f0-9]{32}$/.test(s)) return json({ error: "bad space" }, 400);
  const store = getStore({ name: "sync", consistency: "strong" });
  const headKey = `${s}/head`;
  const head = async () => ((await store.get(headKey, { type: "json" })) as { n: number; snap: number } | null) ?? { n: 0, snap: -1 };
  const entry = (n: number) => store.get(`${s}/e/${n}`, { type: "arrayBuffer" });

  if (req.method === "GET" && op === "pull") {
    const since = Math.max(0, Number(url.searchParams.get("since")) || 0);
    const h = await head();
    const entries: { n: number; d: string }[] = [];
    // the head is only a hint (it is written after the entry), so also look one step past it
    const upto = Math.min(h.n, since + 100);
    const got = await Promise.all(Array.from({ length: Math.max(0, upto - since) }, (_, i) => entry(since + 1 + i)));
    for (let i = 0; i < got.length && got[i]; i++) entries.push({ n: since + 1 + i, d: b64(got[i]!) });
    let n = since + entries.length;
    if (entries.length === got.length && since < 1e9) {
      for (let extra = 0; extra < 20; extra++) {
        const e = await entry(n + 1);
        if (!e) break;
        entries.push({ n: n + 1, d: b64(e) });
        n++;
      }
    }
    const last = entries.length ? entries[entries.length - 1].n : 0;
    return json({ entries, head: Math.max(h.n, last), snap: h.snap, more: n < h.n });
  }

  if (req.method === "POST" && op === "push") {
    const since = Number(url.searchParams.get("since"));
    if (!Number.isInteger(since) || since < 0) return json({ error: "bad since" }, 400);
    const body = await req.arrayBuffer();
    if (!body.byteLength || body.byteLength > MAX) return json({ error: "size" }, 413);
    // the device must have read everything before adding: the next number must still be free
    if (since > 0 && !(await entry(since))) return json({ error: "behind", head: (await head()).n }, 409);
    const w = await store.set(`${s}/e/${since + 1}`, body, { onlyIfNew: true });
    if (!w.modified) return json({ error: "behind", head: (await head()).n }, 409);
    const h = await head();
    if (h.n < since + 1) await store.setJSON(headKey, { ...h, n: since + 1 });
    return json({ n: since + 1 });
  }

  if (req.method === "PUT" && op === "snap") {
    const n = Number(url.searchParams.get("n"));
    const body = await req.arrayBuffer();
    if (!Number.isInteger(n) || n < 0) return json({ error: "bad n" }, 400);
    if (!body.byteLength || body.byteLength > MAX) return json({ error: "البيانات أكبر من الحد المسموح للمزامنة" }, 413);
    const h = await head();
    if (n < h.snap) return json({ ok: true, skipped: true });
    await store.set(`${s}/snap`, body, { metadata: { n } });
    await store.setJSON(headKey, { n: Math.max(h.n, n), snap: n });
    return json({ ok: true });
  }

  if (req.method === "GET" && op === "snap") {
    const r = await store.getWithMetadata(`${s}/snap`, { type: "arrayBuffer" });
    if (!r) return json({ error: "none" }, 404);
    return new Response(r.data, { headers: { "Content-Type": "application/octet-stream", "Cache-Control": "no-store", "X-N": String(r.metadata?.n ?? 0) } });
  }
  return json({ error: "bad request" }, 400);
};

export const config = { path: "/api/sync" };
