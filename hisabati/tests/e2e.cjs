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

async function main() {
  const srv = spawn(process.execPath, [path.join(__dirname, "server.cjs"), path.join(__dirname, "..", "out"), String(PORT)], { stdio: "ignore" });
  await sleep(800);
  const br = await chromium.launch(process.env.HTTPS_PROXY ? { proxy: { server: process.env.HTTPS_PROXY, bypass: "localhost,127.0.0.1" } } : {});
  try {
    const ctx = await br.newContext({ viewport: { width: 400, height: 860 } });
    const p = await ctx.newPage();
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("dialog", (d) => d.accept());
    const total = async (c) => plain(await p.innerText(`[data-testid="total-${c}"]`));

    await p.goto(B + "/login/");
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
    await p.locator('[data-testid="wallet-chip"]', { hasText: "دولار نقداً" }).click();
    await p.click('[data-testid="tx-form"] button[type="submit"]');
    await p.waitForSelector('[data-testid="balance-card"]');
    check("income in dollars", (await total("USD")).includes("250"), await total("USD"));

    // exchange 100$ -> 1,300,000 lira
    await p.goto(B + "/add/?type=transfer");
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

    // a new wallet in Turkish lira
    await p.goto(B + "/wallets/");
    await p.fill('input[name="name"]', "ليرة تركية");
    await p.selectOption('[data-testid="new-wallet-cur"]', "TRY");
    await p.fill('input[name="opening"]', "1000");
    await p.click('form:has([data-testid="new-wallet-cur"]) button[type="submit"]');
    await sleep(500);
    await p.goto(B + "/");
    check("third currency appears on its own", (await total("TRY")).includes("1,000"));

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
