// Browser tests of «حساباتي» (run after `npm run build`): node tests/e2e.cjs
const { spawn } = require("child_process");
const path = require("path");
const { chromium } = require("playwright");

const PORT = 3000 + Math.floor(Math.random() * 900) + 100;
const B = `http://localhost:${PORT}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failed = 0;
const check = (name, ok, extra = "") => { console.log(`${ok ? "✓" : "✗"} ${name}${extra ? "  — " + extra : ""}`); if (!ok) failed++; };
const plain = (s) => s.replace(/[\u2066-\u2069]/g, "");

// stand-in for Google sign-in and the backup functions on the server
const CLOUD = "https://htggywpbbaceijxiixyf.supabase.co";
function makeCloud() {
  const store = new Map(); let puts = 0;
  const user = { id: "11111111-2222-3333-4444-555555555555", email: "raed@gmail.com", aud: "authenticated", role: "authenticated", app_metadata: { provider: "google" }, user_metadata: { full_name: "رائد" }, identities: [] };
  return {
    puts: () => puts, store,
    async handle(route) {
      const req = route.request(), u = new URL(req.url()), p = u.pathname;
      const json = (b, status = 200) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(b) });
      if (p === "/auth/v1/authorize") {
        const back = u.searchParams.get("redirect_to");
        const exp = Math.floor(Date.now() / 1000) + 3600;
        return route.fulfill({ status: 302, headers: { location: `${back}#access_token=tok&expires_in=3600&expires_at=${exp}&refresh_token=ref&token_type=bearer&provider_token=g` } });
      }
      if (p === "/auth/v1/user") return json(user);
      if (p === "/auth/v1/logout") return route.fulfill({ status: 204 });
      const body = req.postDataJSON?.() ?? {};
      if (p === "/auth/v1/token") {
        if (u.searchParams.get("grant_type") === "password") {
          if (body.password !== "secret1") return json({ error: "invalid_grant", error_description: "Invalid login credentials" }, 400);
          const tok = body.email === "raed@rahman.app" ? "tok" : "tok-x";
          return json({ access_token: tok, refresh_token: "ref", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, token_type: "bearer", user });
        }
        return json({ access_token: "tok", refresh_token: "ref", expires_in: 3600, token_type: "bearer", user });
      }
      if (p === "/rest/v1/rpc/my_access") return json({ ok: req.headers()["authorization"] === "Bearer tok", name: "" });
      if (p === "/rest/v1/rpc/hisabati_backup_put") {
        puts++;
        if (body.p_keep_old && store.has("latest")) store.set("old", store.get("latest"));
        store.set("latest", { data: body.p_data, updated_at: new Date().toISOString() });
        return json(new Date().toISOString());
      }
      if (p === "/rest/v1/rpc/hisabati_backup_list") return json([...store].map(([slot, v]) => ({ slot, updated_at: v.updated_at, size: v.data.length })));
      if (p === "/rest/v1/rpc/hisabati_backup_get") { const v = store.get(body.p_slot ?? "latest"); return json(v ? [v] : []); }
      return json({ message: "not mocked " + p }, 404);
    },
  };
}

async function main() {
  const srv = spawn(process.execPath, [path.join(__dirname, "server.cjs"), path.join(__dirname, "..", "out"), String(PORT)], { stdio: "ignore" });
  await sleep(800);
  const br = await chromium.launch(process.env.HTTPS_PROXY ? { proxy: { server: process.env.HTTPS_PROXY, bypass: "localhost,127.0.0.1" } } : {});
  try {
    const cloud = makeCloud();
    const ctx = await br.newContext({ viewport: { width: 400, height: 860 } });
    await ctx.route(CLOUD + "/**", (r) => cloud.handle(r));
    const p = await ctx.newPage();
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("dialog", (d) => d.accept());
    // open a page and wait until its data is shown
    const go = async (u, sel = "main h1, main [data-testid]") => { await p.goto(B + u); await p.waitForSelector(sel, { timeout: 15000 }); };
    const total = async (c) => plain(await p.innerText(`[data-testid="total-${c}"]`));

    await p.goto(B + "/login/");
    await p.waitForSelector('[data-testid="access-gate"]', { timeout: 15000 });
    check("the app opens only with an account", !(await p.isVisible('input[name="confirm"]')));
    await p.fill('[data-testid="gate-login"]', "someone");
    await p.fill('[data-testid="gate-password"]', "secret1");
    await p.click('[data-testid="gate-submit"]');
    await p.waitForSelector('[data-testid="gate-msg"]');
    check("an account without this app is refused", (await p.innerText('[data-testid="gate-msg"]')).includes("غير مصرّح"));
    await p.fill('[data-testid="gate-login"]', "raed");
    await p.click('[data-testid="gate-submit"]');
    check("login offers Google first", !!(await p.waitForSelector('[data-testid="google-login"]', { timeout: 15000 }).catch(() => null)));
    await p.click("summary:has-text('بلا جيميل')");
    await p.fill('input[name="name"]', "رائد");
    await p.fill('input[name="cash"]', "500000");
    await p.fill('input[name="usd"]', "200");
    await p.fill('input[name="username"]', "raed");
    await p.fill('input[name="password"]', "secret12");
    await p.fill('input[name="confirm"]', "secret12");
    await p.click('button[type="submit"]');
    await p.waitForSelector('[data-testid="balance-card"]', { timeout: 20000 });
    check("first run: lira and dollar shown apart", (await total("SYP")).includes("500,000") && (await total("USD")).includes("200"), `${await total("SYP")} | ${await total("USD")}`);
    check("phone has the bottom bar with +", await p.isVisible('[data-testid="fab"]'));

    // spend 25,000 lira on food: two taps
    await p.click('[data-testid="btn-expense"]');
    await p.fill('[data-testid="amount"]', "25000");
    await p.locator('[data-testid="cat-tile"]', { hasText: "طعام" }).click();
    await p.click('[data-testid="tx-form"] button[type="submit"]');
    await p.waitForSelector('[data-testid="balance-card"]');
    check("expense lowers the lira only", (await total("SYP")).includes("475,000") && (await total("USD")).includes("200"));

    // received 50$ salary into the dollar wallet
    await p.click('[data-testid="btn-income"]');
    await p.fill('[data-testid="amount"]', "50");
    await p.locator('[data-testid="cat-tile"]', { hasText: "الراتب" }).click();
    await p.click('[data-testid="cur-USD"]');
    check("choosing the dollar sends it to the dollar wallet", (await p.textContent('[data-testid="wallet-note"]')).includes("دولار نقداً"));
    await p.click('[data-testid="tx-form"] button[type="submit"]');
    await p.waitForSelector('[data-testid="balance-card"]');
    check("income in dollars", (await total("USD")).includes("250"), await total("USD"));

    // exchange 100$ -> 1,300,000 lira
    await go("/add/?type=transfer", '[data-testid="amount"]');
    await p.fill('[data-testid="amount"]', "100");
    await p.locator('[data-testid="wallet-chip"]', { hasText: "دولار نقداً" }).click();
    await p.locator('[data-testid="to-chip"]', { hasText: "ليرة نقداً" }).click();
    check("exchange asks how much arrived", await p.isVisible('[data-testid="to-amount"]'));
    await p.fill('[data-testid="to-amount"]', "1300000");
    await p.click('[data-testid="tx-form"] button[type="submit"]');
    await p.waitForSelector('[data-testid="balance-card"]');
    check("exchange: dollars down, liras up", (await total("USD")).includes("150") && (await total("SYP")).includes("1,775,000"), `${await total("SYP")} | ${await total("USD")}`);

    const list = plain(await p.innerText('[data-testid="tx-list"]'));
    check("recent list shows each currency", list.includes("$") && list.includes("ل.س") && list.includes("طعام"));

    await p.goto(B + "/reports/");
    await p.waitForSelector('[data-testid="cur-tabs"]');
    const rep = plain(await p.innerText("main"));
    check("reports: lira expenses not mixed with dollars", rep.includes("25,000") && !rep.includes("25,050"));
    await p.click('[data-testid="cur-tabs"] >> text=دولار');
    await sleep(500);
    check("reports: dollar tab shows the salary", plain(await p.innerText("main")).includes("50"));

    await p.goto(B + "/more/");
    for (const t of ["المحافظ", "الديون", "الميزانية", "الإعدادات"]) check(`«المزيد» has ${t}`, (await p.innerText("main")).includes(t));

    // a debt in dollars
    await p.goto(B + "/debts/");
    await p.fill('input[name="person"]', "أبو أحمد");
    await p.fill('form:has(input[name="person"]) input[name="amount"]', "40");
    await p.selectOption('form:has(input[name="person"]) select[name="wallet_id"]', { label: "المحفظة: دولار نقداً ($)" });
    await p.click('form:has(input[name="person"]) button[type="submit"]');
    await p.waitForURL(/debts\/view/);
    check("debt kept in dollars", plain(await p.innerText("main")).includes("40 $"));
    await p.goto(B + "/");
    check("home shows the dollar debt", plain(await p.innerText("main")).includes("لي 40 $") && (await total("USD")).includes("110"));

    // gold: buy 3 grams with 300$ (needs dollars first)
    await go("/add/?type=income", '[data-testid="amount"]');
    await p.fill('[data-testid="amount"]', "400");
    await p.click('[data-testid="cur-USD"]');
    await p.click('[data-testid="tx-form"] button[type="submit"]');
    await p.waitForSelector('[data-testid="balance-card"]');
    await go("/add/?type=transfer", '[data-testid="amount"]');
    await p.fill('[data-testid="amount"]', "300");
    await p.locator('[data-testid="wallet-chip"]', { hasText: "دولار نقداً" }).click();
    await p.locator('[data-testid="to-chip"]', { hasText: "ادخار الذهب" }).click();
    check("buying gold asks for grams", (await p.innerText('[data-testid="tx-form"]')).includes("كم غراماً"));
    await p.fill('[data-testid="to-amount"]', "3");
    await p.click('[data-testid="tx-form"] button[type="submit"]');
    await p.waitForSelector('[data-testid="balance-card"]');
    check("gold kept in grams", (await total("GOLD")).includes("3 غ") && (await total("USD")).includes("210"), `${await total("GOLD")} | ${await total("USD")}`);
    await go("/wallets/", '[data-testid="gold-price"]');
    await p.fill('[data-testid="gold-price"]', "95");
    await p.click('form:has([data-testid="gold-price"]) button[type="submit"]');
    await p.waitForSelector("text=حُفظ سعر الغرام", { timeout: 10000 }).catch(() => {});
    await go("/", '[data-testid="total-GOLD"]');
    check("gold value shown in dollars", (await total("GOLD")).includes("285 $"), await total("GOLD"));
    await go("/wallets/", '[data-testid="new-wallet-cur"]');
    const optsCur = await p.$$eval('[data-testid="new-wallet-cur"] option', (o) => o.map((x) => x.value));
    check("only lira, dollar and gold", optsCur.join(",") === "SYP,USD,GOLD", optsCur.join(","));

    // a new spending item, straight from recording, then renamed
    await go("/add/?type=expense", '[data-testid="amount"]');
    await p.click('[data-testid="cat-manage"]');
    await p.fill('[data-testid="add-cat"] input[name="name"]', "مصروف الأولاد");
    await p.fill('[data-testid="add-cat"] input[name="icon"]', "👶");
    await p.click('[data-testid="add-cat"] button[type="submit"]');
    await p.waitForURL(/\/add/);
    check("new item appears as a tile", (await p.locator('[data-testid="cat-tile"]', { hasText: "مصروف الأولاد" }).count()) === 1);
    await go("/categories/?type=expense", '[data-testid="cat-row"]');
    const row = p.locator('[data-testid="cat-row"]').filter({ has: p.locator('input[value="مصروف الأولاد"]') });
    await row.locator('input[name="name"]').fill("مصروف المدرسة للأولاد");
    await row.locator('button[type="submit"]').click();
    await p.waitForSelector("text=تم الحفظ", { timeout: 10000 }).catch(() => {});
    await go("/add/?type=expense", '[data-testid="amount"]');
    check("renamed item", (await p.locator('[data-testid="cat-tile"]', { hasText: "مصروف المدرسة للأولاد" }).count()) === 1);
    await go("/categories/?type=income", '[data-testid="add-cat"]');
    await p.fill('[data-testid="add-cat"] input[name="name"]', "إيجار المحل");
    await p.click('[data-testid="add-cat"] button[type="submit"]');
    await p.waitForSelector("text=تمت إضافة البند", { timeout: 10000 }).catch(() => {});
    await go("/add/?type=income", '[data-testid="amount"]');
    check("new income item", (await p.locator('[data-testid="cat-tile"]', { hasText: "إيجار المحل" }).count()) === 1);

    // link Google from the settings: the data goes to the server by itself
    await go("/settings/", '[data-testid="cloud-card"] [data-testid="google-login"]');
    await p.click('[data-testid="cloud-card"] [data-testid="google-login"]');
    await p.waitForSelector("text=رُبط حساب Google", { timeout: 20000 }).catch(async () => console.log("DEBUG", p.url(), errors));
    check("linking Google sends a copy", cloud.puts() >= 1 && cloud.store.has("latest"));
    const before = cloud.puts();
    await go("/add/?type=expense", '[data-testid="amount"]');
    await p.fill('[data-testid="amount"]', "7000");
    await p.locator('[data-testid="cat-tile"]', { hasText: "مواصلات" }).click();
    await p.click('[data-testid="tx-form"] button[type="submit"]');
    await p.waitForSelector('[data-testid="balance-card"]');
    await sleep(10000);
    check("a new change is backed up by itself", cloud.puts() > before, `${before} -> ${cloud.puts()}`);
    const sypA = await total("SYP");

    // a new phone: sign in with Google and everything comes back
    const ctx2 = await br.newContext({ viewport: { width: 400, height: 860 } });
    await ctx2.route(CLOUD + "/**", (r) => cloud.handle(r));
    const q = await ctx2.newPage();
    q.on("pageerror", (e) => errors.push("B: " + e.message));
    await q.goto(B + "/login/");
    await q.click('[data-testid="gate-google"]');
    await q.waitForSelector('[data-testid="balance-card"]', { timeout: 30000 }).catch(async () => console.log("DEBUG2", q.url(), (await q.innerText("body")).slice(0, 400), errors));
    const sypB = plain(await q.innerText('[data-testid="total-SYP"]'));
    check("new phone: data back after Google sign-in", sypB === sypA && (await q.innerText("main")).includes("مواصلات"), `${sypA} | ${sypB}`);
    await q.goto(B + "/add/?type=expense");
    await q.waitForSelector('[data-testid="cat-tile"]', { timeout: 15000 });
    check("new phone has the new items too", (await q.locator('[data-testid="cat-tile"]', { hasText: "مصروف المدرسة للأولاد" }).count()) === 1);
    await ctx2.close();

    // a fresh phone with a new Google account starts clean
    // demo data and every page opens
    await p.goto(B + "/settings/");
    await p.click("text=تحميل بيانات تجريبية");
    await sleep(1500);
    for (const u of ["/", "/transactions/", "/reports/", "/budget/", "/goals/", "/wallets/", "/debts/", "/more/", "/add/"]) {
      await p.goto(B + u); await sleep(400);
      check(`page opens ${u}`, !(await p.innerText("body")).includes("خطأ") || u === "/settings/");
    }
    check("no page errors", errors.length === 0, errors.join(" | "));
  } finally {
    await br.close(); srv.kill();
  }
  console.log(failed ? `${failed} failed` : "all tests passed");
  process.exit(failed ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(1); });
