// A small stand-in for the school's Supabase (accounts + the academy_* functions of
// supabase/004_academy_cloud.sql), used by the browser tests through Playwright's route().
const URL_ = "https://htggywpbbaceijxiixyf.supabase.co";

function makeMock() {
  const users = new Map(); // email -> { id, password, name, roles, founder }
  const spaces = []; // { id, name, secret }
  const log = new Map(); // space -> Map(n -> d)
  const snaps = new Map(); // space -> [{ n, d, at }]
  const tokens = new Map(); // token -> user
  let uid = 0;
  const addUser = (login, password, name, roles, founder = false) => {
    const email = login.includes("@") ? login : `${login}@rahman.app`;
    users.set(email, { id: `00000000-0000-4000-8000-${String(++uid).padStart(12, "0")}`, email, password, name, roles, founder });
  };
  const b64u = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const jwt = (u) => `${b64u({ alg: "HS256", typ: "JWT" })}.${b64u({ sub: u.id, email: u.email, role: "authenticated", exp: Math.floor(Date.now() / 1000) + 3600 })}.sig`;
  const head = (s) => Math.max(0, ...[...(log.get(s)?.keys() ?? [])], ...(snaps.get(s) ?? []).map((x) => x.n));
  const isMember = (u) => u && (u.founder || u.roles.includes("manager") || u.roles.includes("admin"));

  const rpc = {
    is_manager: (u) => !!u && (u.founder || u.roles.includes("manager")),
    academy_mine: (u) => (isMember(u) ? spaces.map((s) => ({ ...s, head: head(s.id) })) : []),
    academy_create: (u, a) => {
      if (!rpc.is_manager(u)) throw new Error("هذه العملية للمدير فقط");
      const id = `11111111-0000-4000-8000-${String(spaces.length + 1).padStart(12, "0")}`;
      spaces.push({ id, name: a.p_name, secret: a.p_secret });
      log.set(id, new Map());
      snaps.set(id, []);
      return id;
    },
    academy_pull: (u, a) => {
      if (!isMember(u)) throw new Error("لا تملك صلاحية الوصول إلى بيانات الأكاديمية");
      const L = log.get(a.p_space) ?? new Map();
      const h = head(a.p_space);
      const entries = [];
      for (let n = a.p_since + 1; n <= h && entries.length < 100; n++) if (L.has(n)) entries.push({ n, d: L.get(n) });
      const sn = snaps.get(a.p_space) ?? [];
      const last = entries.length ? entries[entries.length - 1].n : a.p_since;
      return { entries, head: h, snap: sn.length ? Math.max(...sn.map((x) => x.n)) : -1, more: last < h };
    },
    academy_push: (u, a) => {
      if (!isMember(u)) throw new Error("لا تملك صلاحية الوصول إلى بيانات الأكاديمية");
      const h = head(a.p_space);
      if (a.p_since !== h) return -1;
      log.get(a.p_space).set(h + 1, a.p_d);
      return h + 1;
    },
    academy_snap_put: (u, a) => {
      if (!isMember(u)) throw new Error("لا تملك صلاحية الوصول إلى بيانات الأكاديمية");
      const sn = snaps.get(a.p_space);
      if (sn.length && a.p_n < Math.max(...sn.map((x) => x.n))) return null;
      const i = sn.findIndex((x) => x.n === a.p_n);
      const row = { n: a.p_n, d: a.p_d, size: a.p_d.length, at: new Date().toISOString(), by_name: u.name };
      if (i >= 0) sn[i] = row; else sn.push(row);
      sn.sort((x, y) => y.n - x.n);
      sn.splice(30);
      return null;
    },
    academy_snap_get: (u, a) => {
      if (!isMember(u)) throw new Error("لا تملك صلاحية الوصول إلى بيانات الأكاديمية");
      const sn = snaps.get(a.p_space) ?? [];
      const r = a.p_n == null ? sn[0] : sn.find((x) => x.n === a.p_n);
      return r ? [{ n: r.n, d: r.d, at: r.at }] : [];
    },
    academy_snap_list: (u, a) => (snaps.get(a.p_space) ?? []).map(({ n, size, at, by_name }) => ({ n, size, at, by_name })),
  };

  async function handle(route) {
    const req = route.request();
    const u = new URL(req.url());
    const auth = (req.headers()["authorization"] ?? "").replace(/^Bearer /, "");
    const me = tokens.get(auth) ?? null;
    const ok = (body, status = 200, headers = {}) => route.fulfill({ status, contentType: "application/json", headers: { "access-control-allow-origin": "*", ...headers }, body: JSON.stringify(body) });
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" } });
    const p = u.pathname;
    if (p === "/auth/v1/token") {
      const b = JSON.parse(req.postData() || "{}");
      const usr = users.get(b.email);
      if (!usr || usr.password !== b.password) return ok({ code: 400, error_code: "invalid_credentials", msg: "Invalid login credentials" }, 400);
      const t = jwt(usr);
      tokens.set(t, usr);
      return ok({ access_token: t, token_type: "bearer", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: "r" + usr.id, user: { id: usr.id, email: usr.email, aud: "authenticated", role: "authenticated", app_metadata: {}, user_metadata: {}, identities: [], created_at: new Date().toISOString() } });
    }
    if (p === "/auth/v1/user") return me ? ok({ id: me.id, email: me.email, aud: "authenticated", role: "authenticated", app_metadata: {}, user_metadata: {}, identities: [{ provider: "email", identity_data: { email: me.email } }] }) : ok({ msg: "no" }, 401);
    if (p === "/auth/v1/logout") return route.fulfill({ status: 204, headers: { "access-control-allow-origin": "*" } });
    if (p === "/rest/v1/profiles") {
      const id = (u.searchParams.get("id") ?? "").replace("eq.", "");
      const usr = [...users.values()].find((x) => x.id === id);
      if (!usr) return ok({ code: "PGRST116", message: "JSON object requested, multiple (or no) rows returned" }, 406);
      return ok({ full_name: usr.name, is_founder: usr.founder, active: true });
    }
    if (p === "/rest/v1/user_roles") {
      const id = (u.searchParams.get("user_id") ?? "").replace("eq.", "");
      const usr = [...users.values()].find((x) => x.id === id);
      return ok((usr?.roles ?? []).map((role) => ({ role })));
    }
    if (p.startsWith("/rest/v1/rpc/")) {
      const fn = p.slice("/rest/v1/rpc/".length);
      if (!rpc[fn]) return ok({ code: "PGRST202", message: `Could not find the function public.${fn}` }, 404);
      try {
        return ok(rpc[fn](me, JSON.parse(req.postData() || "{}")));
      } catch (e) {
        return ok({ code: "P0001", message: e.message }, 400);
      }
    }
    return ok({ message: "not mocked: " + p }, 404);
  }
  return { URL: URL_, handle, addUser, spaces, log, snaps };
}
module.exports = { makeMock };
