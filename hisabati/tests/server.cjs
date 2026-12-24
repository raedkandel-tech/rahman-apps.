// static out/ + in-memory copy of the /api/sync protocol (worker/index.js)
const http = require("http"), fs = require("fs"), path = require("path");
const root = process.argv[2], port = Number(process.argv[3] || 3050);
const spaces = new Map();
const sp = (s) => { if (!spaces.has(s)) spaces.set(s, { head: 0, snap: -1, entries: new Map(), snapData: null }); return spaces.get(s); };
const types = { ".html": "text/html", ".js": "application/javascript", ".css": "text/css", ".wasm": "application/wasm", ".json": "application/json", ".png": "image/png", ".woff2": "font/woff2", ".woff": "font/woff", ".webmanifest": "application/manifest+json", ".txt": "text/plain" };
http.createServer((req, res) => {
  const u = new URL(req.url, "http://x");
  if (u.pathname === "/api/sync") {
    const s = sp(u.searchParams.get("s")), op = u.searchParams.get("op");
    const json = (b, st = 200) => { res.writeHead(st, { "Content-Type": "application/json" }); res.end(JSON.stringify(b)); };
    const body = () => new Promise((r) => { const c = []; req.on("data", (d) => c.push(d)); req.on("end", () => r(Buffer.concat(c))); });
    if (req.method === "GET" && op === "pull") {
      const since = Number(u.searchParams.get("since")) || 0; const entries = [];
      for (let n = since + 1; n <= s.head && entries.length < 100; n++) { const d = s.entries.get(n); if (!d) break; entries.push({ n, d: d.toString("base64") }); }
      const last = entries.length ? entries[entries.length - 1].n : since;
      return json({ entries, head: s.head, snap: s.snap, more: last < s.head });
    }
    if (req.method === "POST" && op === "push") return body().then((b) => {
      const since = Number(u.searchParams.get("since"));
      if ((since > 0 && !s.entries.has(since)) || s.entries.has(since + 1)) return json({ error: "behind", head: s.head }, 409);
      s.entries.set(since + 1, b); s.head = Math.max(s.head, since + 1); json({ n: since + 1 });
    });
    if (req.method === "PUT" && op === "snap") return body().then((b) => {
      const n = Number(u.searchParams.get("n")); if (n < s.snap) return json({ ok: true, skipped: true });
      s.snapData = b; s.snap = n; s.head = Math.max(s.head, n); json({ ok: true });
    });
    if (req.method === "GET" && op === "snap") { if (!s.snapData) return json({ error: "none" }, 404); res.writeHead(200, { "Content-Type": "application/octet-stream", "X-N": String(s.snap) }); return res.end(s.snapData); }
    return json({ error: "bad" }, 400);
  }
  let p = path.join(root, decodeURIComponent(u.pathname));
  if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, "index.html");
  if (!fs.existsSync(p)) p = path.join(root, "404.html");
  res.writeHead(200, { "Content-Type": types[path.extname(p)] || "application/octet-stream" });
  fs.createReadStream(p).pipe(res);
}).listen(port, () => console.log("up", port));
