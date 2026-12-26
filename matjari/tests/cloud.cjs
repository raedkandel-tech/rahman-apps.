// Browser test of the account lock and the cloud copy (run after `npm run build`): node tests/cloud.cjs
// A stand-in answers for Supabase; the copy it keeps is handed to a second "phone".
const { spawn } = require("child_process");
const path = require("path");
const { chromium } = require("playwright");

const PORT = 3000 + Math.floor(Math.random() * 900) + 100;
const B = `http://localhost:${PORT}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failed = 0;
const check = (name, ok, extra = "") => { console.log(`${ok ? "✓" : "✗"} ${name}${extra ? "  — " + extra : ""}`); if (!ok) failed++; };
const USER = { id: "bbbbbbbb-0000-0000-0000-000000000001", email: "owner@gmail.com", aud: "authenticated", role: "authenticated", app_metadata: {}, user_metadata: { full_name: "صاحب المحل" }, identities: [] };
let stored = null, puts = 0;

async function phone(br, signedIn) {
  const ctx = await br.newContext({ viewport: { width: 400, height: 860 }, isMobile: true, hasTouch: true });
  await ctx.route("https://htggywpbbaceijxiixyf.supabase.co/**", async (r) => {
    const u = new URL(r.request().url());
    const h = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
    if (r.request().method() === "OPTIONS") return r.fulfill({ status: 200, headers: h });
    let body = [];
    if (u.pathname.endsWith("/my_access")) body = { ok: true, name: "صاحب المحل" };
    else if (u.pathname.endsWith("/app_backup_put")) { stored = { data: JSON.parse(r.request().postData()).p_data, updated_at: new Date().toISOString() }; puts++; body = stored.updated_at; }
    else if (u.pathname.endsWith("/app_backup_get")) body = stored ? [stored] : [];
    else if (u.pathname.includes("/auth/v1/user")) body = USER;
    return r.fulfill({ status: 200, contentType: "application/json", headers: h, body: JSON.stringify(body) });
  });
  if (signedIn) await ctx.addInitScript((USER) => {
    localStorage.setItem("matjari_cloud", JSON.stringify({ access_token: "tok", refresh_token: "r", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, token_type: "bearer", user: USER }));
  }, USER);
  const p = await ctx.newPage();
  p.errs = [];
  p.on("pageerror", (e) => p.errs.push(e.message));
  return { ctx, p };
}

(async () => {
  const srv = spawn(process.execPath, [path.join(__dirname, "server.cjs"), path.join(__dirname, "..", "out"), String(PORT)], { stdio: "ignore" });
  for (let i = 0; i < 50; i++) { try { await fetch(B); break; } catch { await sleep(200); } }
  const br = await chromium.launch();
  let errs = [];
  try {
    // 1) no account: locked
    let { ctx, p } = await phone(br, false);
    await p.goto(B + "/");
    await p.waitForSelector('[data-testid="gate-google"]', { timeout: 20000 }).catch(() => {});
    check("without an account the app is locked", (await p.locator('[data-testid="gate-google"]').count()) > 0 && (await p.locator('input[name="store"]').count()) === 0);
    await ctx.close();

    // 2) first phone: set up the shop, its copy goes to the cloud by itself
    ({ ctx, p } = await phone(br, true));
    await p.goto(B + "/");
    await p.waitForSelector('input[name="store"]', { timeout: 20000 });
    check("with the account the shop set-up opens", true);
    await p.fill('input[name="store"]', "محل السحابة");
    await p.fill('input[name="name"]', "صاحب المحل");
    await p.fill('input[name="username"]', "owner");
    await p.fill('input[name="password"]', "owner123");
    await p.fill('input[name="confirm"]', "owner123");
    await p.locator('button[type="submit"]').first().tap();
    await p.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 20000 });
    for (let i = 0; i < 40 && !stored; i++) await sleep(500);
    check("the new shop is saved in the cloud by itself", !!stored, `copies sent: ${puts}`);
    await p.goto(B + "/settings/");
    await p.waitForSelector('[data-testid="cloud-card"]', { timeout: 15000 });
    const card = await p.locator('[data-testid="cloud-card"]').innerText();
    check("settings show the cloud copy and the account", card.includes("owner@gmail.com"), card.split("\n").slice(0, 2).join(" | "));
    const n0 = puts;
    await p.locator('[data-testid="cloud-now"]').tap();
    for (let i = 0; i < 20 && puts === n0; i++) await sleep(300);
    check("«احفظ الآن» sends a copy", puts > n0);
    errs = errs.concat(p.errs);
    await ctx.close();

    // 3) a new phone with the same account: the shop comes back
    ({ ctx, p } = await phone(br, true));
    await p.goto(B + "/");
    await p.waitForSelector('input[name="username"]', { timeout: 25000 });
    const setupShown = await p.locator('input[name="store"]').count();
    const title = await p.locator("h1").first().innerText();
    check("a new phone gets the shop back (no set-up form)", setupShown === 0 && title.includes("محل السحابة"), title);
    await p.fill('input[name="username"]', "owner");
    await p.fill('input[name="password"]', "owner123");
    await p.locator('button[type="submit"]').first().tap();
    await p.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 20000 });
    check("…and its owner signs in with the same password", true);
    // coming back from Google: straight into the shop, no password
    await p.evaluate(() => { localStorage.removeItem("store_sid"); sessionStorage.removeItem("store_sid"); });
    await p.goto(B + "/login/?via=google");
    await p.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 20000 }).catch(() => {});
    check("back from Google it enters the shop with no password", !new URL(p.url()).pathname.startsWith("/login"), p.url());
    errs = errs.concat(p.errs);
    await ctx.close();
    check("no page errors", errs.length === 0, errs.slice(0, 2).join(" | "));
  } catch (e) { check("run", false, e.message); }
  await br.close(); srv.kill();
  console.log(failed ? `\n${failed} failed` : "\nall tests passed");
  process.exit(failed ? 1 : 0);
})();
