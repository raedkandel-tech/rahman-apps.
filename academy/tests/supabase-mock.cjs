// A small stand-in for the school's Supabase (accounts + the academy_* functions of
// supabase/004_academy_cloud.sql), used by the browser tests through Playwright's route().
const URL_ = "https://htggywpbbaceijxiixyf.supabase.co";

function makeMock() {
  const users = new Map(); // email -> { id, password, name, roles, founder, centers }
  const centers = [{ id: 1, name: "مركز الرحمن" }, { id: 2, name: "أكاديمية الرحمن القرآنية أونلاين" }];
  const stats = new Map(); // space -> { stats, at }
  const spaces = []; // { id, name, secret }
  const log = new Map(); // space -> Map(n -> d)
  const snaps = new Map(); // space -> [{ n, d, at }]
  const tokens = new Map(); // token -> user
  let uid = 0;
  const addUser = (login, password, name, roles, founder = false, scope = []) => {
    const email = login.includes("@") ? login : `${login}@rahman.app`;
    users.set(email, { id: `00000000-0000-4000-8000-${String(++uid).padStart(12, "0")}`, email, password, name, roles, founder, scope });
  };
  const b64u = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const jwt = (u) => `${b64u({ alg: "HS256", typ: "JWT" })}.${b64u({ sub: u.id, email: u.email, role: "authenticated", exp: Math.floor(Date.now() / 1000) + 3600 })}.sig`;
  const head = (s) => Math.max(0, ...[...(log.get(s)?.keys() ?? [])], ...(snaps.get(s) ?? []).map((x) => x.n));
  const isMgr = (u) => !!u && (u.founder || u.roles.includes("manager"));
  // a scope is a center id (both sections) or "id:male" / "id:female"
  const inScope = (u, s) => u.scope.some((x) => x === s.center_id || (s.section ? x === `${s.center_id}:${s.section}` : String(x).startsWith(`${s.center_id}:`)));
  const SEC = { male: " — ذكور", female: " — إناث" };
  const can = (u, space) => {
    if (!u) return false;
    if (isMgr(u)) return true;
    const s = spaces.find((x) => x.id === space);
    return !!s && (u.roles.includes("admin") || u.roles.includes("examiner") || u.roles.includes("accountant")) && inScope(u, s);
  };
  const fin = (u, space) => {
    if (!u) return false;
    if (isMgr(u)) return true;
    const s = spaces.find((x) => x.id === space);
    return !!s && u.roles.includes("accountant") && inScope(u, s);
  };
  const deny = () => { throw new Error("لا تملك صلاحية الوصول إلى بيانات هذا المركز"); };

  const site = { config: {}, reqs: [] }; // supabase/013_site.sql
  const tlinks = []; // { space_id, teacher_id, user_id, code, name }
  const byId = (id) => [...users.values()].find((x) => x.id === id);
  const rpc = {
    admin_create_user: (u, a) => {
      if (!isMgr(u)) throw new Error("غير مسموح: للمدير فقط");
      const email = `${a.p_login}@rahman.app`;
      if (users.has(email)) throw new Error("اسم الدخول مستخدم مسبقاً، اختر اسماً آخر");
      addUser(a.p_login, a.p_password, a.p_full_name, a.p_roles, false, []);
      return users.get(email).id;
    },
    admin_set_apps: (u, a) => { if (!isMgr(u)) throw new Error("غير مسموح: للمدير فقط"); const t = byId(a.p_user); if (t) t.apps = a.p_apps; return null; },
    site_config: () => site.config,
    site_submit: (u, a) => { const p = a.p; site.reqs.push({ id: site.reqs.length + 1, created_at: new Date().toISOString(), name: p.name, age: +p.age || null, gender: p.gender || null, phone: String(p.phone).replace(/\D/g, ""), country: p.country || null, program: p.program || null, plan: +p.plan || null, pref_time: p.time || null, pay_method: p.pay || null, email: p.email || null, notes: p.notes || null, lang: p.lang, status: "new", staff_note: null }); return site.reqs.length; },
    admin_site_save: (u, a) => { if (!isMgr(u)) throw new Error("غير مسموح: للمدير فقط"); site.config = a.p; return null; },
    admin_site_requests: (u) => (!isMgr(u) ? (() => { throw new Error("غير مسموح: للمدير فقط"); })() : [...site.reqs].reverse()),
    admin_site_request_set: (u, a) => { if (!isMgr(u)) throw new Error("غير مسموح: للمدير فقط"); const r = site.reqs.find((x) => x.id === a.p_id); if (r) { r.status = a.p_status; r.staff_note = a.p_note; } return null; },
    admin_site_request_delete: (u, a) => { if (!isMgr(u)) throw new Error("غير مسموح: للمدير فقط"); site.reqs = site.reqs.filter((x) => x.id !== a.p_id); return null; },
    admin_app_access: (u) => (!isMgr(u) ? deny() : [...users.values()].flatMap((x) => (x.apps || []).map((app) => ({ user_id: x.id, app })))),
    academy_teacher_set: (u, a) => {
      if (!can(u, a.p_space)) deny();
      const i = tlinks.findIndex((x) => x.space_id === a.p_space && x.teacher_id === a.p_teacher);
      if (i >= 0) tlinks.splice(i, 1);
      if (a.p_user) {
        tlinks.push({ space_id: a.p_space, teacher_id: a.p_teacher, user_id: a.p_user, code: a.p_code, name: a.p_name });
        const t = byId(a.p_user); if (t && !t.roles.includes("teacher")) t.roles.push("teacher");
      }
      return null;
    },
    academy_teacher_list: (u, a) => {
      if (!can(u, a.p_space)) deny();
      return tlinks.filter((x) => x.space_id === a.p_space).map((x) => { const t = byId(x.user_id); return { teacher_id: x.teacher_id, user_id: x.user_id, full_name: t?.name, username: t?.email.split("@")[0], active: !t?.disabled }; });
    },
    academy_teacher_accounts: (u) => (!isMgr(u) ? deny() : [...users.values()].filter((x) => x.roles.includes("teacher")).map((x) => ({ user_id: x.id, full_name: x.name, username: x.email.split("@")[0] }))),
    academy_my_teaching: (u) => tlinks.filter((x) => x.user_id === u?.id && !u.disabled).map((x) => ({ space_id: x.space_id, center: spaces.find((s) => s.id === x.space_id)?.name, teacher_id: x.teacher_id, code: x.code, name: x.name })),
    is_manager: (u) => isMgr(u),
    academy_mine: (u) => spaces.filter((s) => can(u, s.id)).map((s) => ({ ...s, head: head(s.id), fin: fin(u, s.id) })),
    academy_free_centers: (u) => {
      if (!isMgr(u)) return [];
      const out = [];
      for (const c of centers) {
        const here = spaces.filter((s) => s.center_id === c.id);
        if (!here.length) out.push({ id: c.id, name: c.name, section: null });
        if (here.some((s) => !s.section)) continue;
        for (const sec of ["male", "female"]) if (!here.some((s) => s.section === sec)) out.push({ id: c.id, name: c.name + SEC[sec], section: sec });
      }
      return out;
    },
    academy_set_section: (u, a) => {
      if (!isMgr(u)) throw new Error("هذه العملية للمدير فقط");
      const s = spaces.find((x) => x.id === a.p_space);
      if (spaces.some((x) => x.center_id === s.center_id && x.id !== s.id)) throw new Error("للمركز مخزن آخر على الخادم");
      s.section = a.p_section;
      s.name = centers.find((c) => c.id === s.center_id).name + (a.p_section ? SEC[a.p_section] : "");
      return s.name;
    },
    academy_stats_put: (u, a) => { if (!can(u, a.p_space)) deny(); stats.set(a.p_space, { stats: { ...(stats.get(a.p_space)?.stats ?? {}), ...a.p_stats }, at: new Date().toISOString() }); return null; },
    academy_stats_all: (u) => {
      if (!isMgr(u)) throw new Error("للمدير فقط");
      return spaces.map((s) => ({ space_id: s.id, center_id: s.center_id, name: s.name, stats: stats.get(s.id)?.stats ?? {}, at: stats.get(s.id)?.at ?? null }));
    },
    academy_create: (u, a) => {
      if (!isMgr(u)) throw new Error("هذه العملية للمدير فقط");
      const c = centers.find((x) => x.id === a.p_center);
      if (!c) throw new Error("المركز غير موجود");
      const sec = a.p_section ?? null;
      if (spaces.some((s) => s.center_id === c.id && (!s.section || !sec || s.section === sec))) throw new Error("بيانات هذا المركز موجودة على الخادم مسبقاً");
      const id = `11111111-0000-4000-8000-${String(spaces.length + 1).padStart(12, "0")}`;
      spaces.push({ id, name: c.name + (sec ? SEC[sec] : ""), secret: a.p_secret, center_id: c.id, section: sec });
      log.set(id, new Map());
      snaps.set(id, []);
      return id;
    },
    academy_pull: (u, a) => {
      if (!can(u, a.p_space)) deny();
      const F = fin(u, a.p_space);
      const L = log.get(a.p_space) ?? new Map();
      const h = head(a.p_space);
      const entries = [];
      for (let n = a.p_since + 1; n <= h && entries.length < 100; n++) if (L.has(n)) {
        const e = L.get(n);
        entries.push(F && e.f ? { n, d: e.d, f: e.f } : { n, d: e.d });
      }
      const sn = snaps.get(a.p_space) ?? [];
      const last = entries.length ? entries[entries.length - 1].n : a.p_since;
      const mx = (k) => { const x = sn.filter((y) => y.fin === k); return x.length ? Math.max(...x.map((y) => y.n)) : -1; };
      return { entries, head: h, snap: mx(F), lite: mx(false), fin: F, more: last < h };
    },
    academy_push: (u, a) => {
      if (!can(u, a.p_space)) deny();
      if (a.p_f && !fin(u, a.p_space)) throw new Error("المالية للمدير والمحاسب فقط");
      const h = head(a.p_space);
      if (a.p_since !== h) return -1;
      log.get(a.p_space).set(h + 1, { d: a.p_d, f: a.p_f || null });
      return h + 1;
    },
    academy_snap_put: (u, a) => {
      if (!can(u, a.p_space)) deny();
      const kind = a.p_fin !== false;
      if (kind && !fin(u, a.p_space)) throw new Error("النسخة الكاملة للمدير والمحاسب فقط");
      const sn = snaps.get(a.p_space);
      const same = sn.filter((x) => x.fin === kind);
      if (same.length && a.p_n < Math.max(...same.map((x) => x.n))) return null;
      const i = sn.findIndex((x) => x.n === a.p_n && x.fin === kind);
      const row = { n: a.p_n, d: a.p_d, size: a.p_d.length, at: new Date().toISOString(), by_name: u.name, fin: kind };
      if (i >= 0) sn[i] = row; else sn.push(row);
      sn.sort((x, y) => y.n - x.n);
      return null;
    },
    academy_snap_get: (u, a) => {
      if (!can(u, a.p_space)) deny();
      const kind = fin(u, a.p_space);
      const sn = (snaps.get(a.p_space) ?? []).filter((x) => x.fin === kind);
      const r = a.p_n == null ? sn[0] : sn.find((x) => x.n === a.p_n);
      return r ? [{ n: r.n, d: r.d, at: r.at }] : [];
    },
    academy_snap_list: (u, a) => !isMgr(u) ? deny() : (snaps.get(a.p_space) ?? []).filter((x) => x.fin).map(({ n, size, at, by_name }) => ({ n, size, at, by_name })),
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
  return { URL: URL_, handle, addUser, site, spaces, log, snaps, stats, tlinks, users };
}
module.exports = { makeMock };
