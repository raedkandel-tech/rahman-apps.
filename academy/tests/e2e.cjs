// Browser tests of the academy (run after `npm run build`): node tests/e2e.cjs
// They start a local copy of the site + sync server, and a stand-in for the school's database.
const { spawn } = require("child_process");
const path = require("path");
const { chromium } = require("playwright");
const { makeMock } = require("./supabase-mock.cjs");

const PORT = 3000 + Math.floor(Math.random() * 900) + 100;
const B = `http://localhost:${PORT}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failed = 0;
const check = (name, ok, extra = "") => {
  console.log(`${ok ? "✓" : "✗"} ${name}${extra ? "  — " + extra : ""}`);
  if (!ok) failed++;
};

async function newDevice(br, mock, w = 1300) {
  const ctx = await br.newContext({ viewport: { width: w, height: 900 } });
  await ctx.route(mock.URL + "/**", (r) => mock.handle(r));
  const p = await ctx.newPage();
  p.errors = [];
  p.on("pageerror", (e) => p.errors.push(e.message));
  p.on("dialog", (d) => d.accept());
  return p;
}
const text = (p) => p.innerText("body");

async function setupManager(a, check) {
  await a.goto(B + "/login/");
  check("a new device has no sign-up: only the academy's accounts", (await a.$$('input[name="confirm"]')).length === 0 && (await a.$$('input[type="file"]')).length === 0);
  await a.fill('input[name="username"]', "boss");
  await a.fill('input[name="password"]', "pass1234");
  await a.click('form:has(input[name="username"]) button');
  await a.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 20000 });
  await a.goto(B + "/settings/?tab=data");
  await a.click("text=تحميل البيانات التجريبية");
  await sleep(2500);
}

async function main() {
  const srv = spawn(process.execPath, [path.join(__dirname, "server.cjs"), path.join(__dirname, "..", "out"), String(PORT)], { stdio: "ignore" });
  await sleep(800);
  const br = await chromium.launch(process.env.HTTPS_PROXY ? { proxy: { server: process.env.HTTPS_PROXY, bypass: "localhost,127.0.0.1" } } : {});
  const mock = makeMock();
  mock.addUser("boss", "pass1234", "المدير العام", ["manager"], true);
  try {
    const a = await newDevice(br, mock);
    await setupManager(a, check);

    /* ---------- money in two currencies ---------- */
    await a.goto(B + "/students/new/");
    await a.fill('input[name="name"]', "طالب الليرة");
    await a.selectOption('[data-testid="select-currency"]', "SYP");
    await a.fill('input[name="monthly_fee"]', "150000");
    await a.click('button[type="submit"]');
    await a.waitForURL(/students\/view/);
    const sid = new URL(a.url()).searchParams.get("id");
    check("student in Syrian pounds", (await text(a)).includes("ل.س 150,000"));
    await a.goto(B + "/invoices/");
    await a.click("text=فاتورة يدوية");
    await a.selectOption('select[name="student_id"]', sid);
    await a.fill('input[name="amount"]', "150000");
    await a.click("text=إنشاء الفاتورة");
    await a.waitForURL(/invoices\/view/);
    check("invoice follows the student's currency", (await a.textContent("article")).includes("ل.س 150,000"));

    // a payment recorded in the wrong currency is corrected afterwards
    await a.goto(B + `/payments/?new=1&student=${sid}`);
    await a.selectOption('select[name="invoice_id"]', "");
    await a.selectOption('select[name="student_id"]', sid);
    await a.fill('input[name="amount"]', "50");
    await a.selectOption('select[name="currency"]', "USD");
    await a.click("text=حفظ وإصدار سند قبض");
    await a.waitForURL(/payments\/view/);
    await a.click('[data-testid="pay-edit"]');
    await a.waitForSelector('[data-testid="pay-edit-form"]');
    const pf = a.locator('[data-testid="pay-edit-form"]');
    await pf.locator('input[name="receipt_no"]').fill("R-EDIT-1");
    await pf.locator('input[name="amount"]').fill("75000");
    await pf.locator('select[name="currency"]').selectOption("SYP");
    await pf.locator("button[type=submit]").click();
    await a.waitForFunction(() => document.body.innerText.includes("تم حفظ التعديل"), null, { timeout: 15000 });
    const art = await a.textContent("article");
    check("a payment's number, amount and currency can be edited", art.includes("ل.س 75,000") && art.includes("R-EDIT-1"), art.slice(0, 160));

    /* ---------- structured report, suggestion, progress ---------- */
    await a.goto(B + `/reports/?new=1&student=${sid}`);
    await a.selectOption('[data-testid="mem-sura"]', "2");
    await a.fill('[data-testid="mem-from"]', "1");
    await a.fill('[data-testid="mem-to"]', "5");
    await a.click("text=حفظ التقرير");
    await a.waitForURL(/ok=/);
    await a.goto(B + `/reports/?new=1&student=${sid}`);
    await a.waitForSelector('[data-testid="report-suggest"]');
    const sf = await a.inputValue('[data-testid="mem-from"]'), st = await a.inputValue('[data-testid="mem-to"]');
    check("next memorization is suggested (6–10)", sf === "6" && st === "10", `${sf}-${st}`);
    check("revision suggested = last memorization", (await a.inputValue('[data-testid="rev-from"]')) === "1");
    await a.goto(B + `/students/view/?id=${sid}`);
    check("progress counts ayat", (await a.textContent('[data-testid="mem-total"]')).includes("5"));
    await a.goto(B + `/students/report/?id=${sid}`);
    check("monthly report", (await a.textContent('[data-testid="month-report"]')).includes("البقرة 1–5"));

    /* ---------- today page ---------- */
    await a.goto(B + "/today/");
    await a.waitForSelector('[data-testid="today-manager"]');
    check("today page for the manager", (await text(a)).includes("لم يدفعوا"));

    /* ---------- teacher device + parent link ---------- */
    await a.goto(B + "/teachers/");
    const th = await a.getAttribute('a[href^="/teachers/view"]', "href");
    await a.goto(B + th);
    await a.click('[data-testid="share-make-teacher"]');
    await a.waitForSelector('[data-testid="share-code"]', { timeout: 20000 });
    const tlink = (await a.textContent('[data-testid="share-link"]')).replace(/^https?:\/\/[^/]+/, B);
    const t = await newDevice(br, mock, 400);
    await t.goto(tlink);
    await t.click('[data-testid="teacher-go"]');
    await t.waitForURL((u) => u.pathname === "/" || u.pathname.startsWith("/today"), { timeout: 20000 });
    await t.waitForSelector('[data-testid="today-teacher"]', { timeout: 20000 });
    check("teacher lands on «حصص اليوم»", true);
    const nav = await t.$$eval("nav a", (els) => els.map((e) => e.textContent.trim()).filter(Boolean));
    check("teacher menu has three items", ["حصص اليوم", "طلابي", "اكتب تقريراً"].every((x) => nav.some((n) => n.includes(x))) && !nav.some((n) => n.includes("الفواتير")), nav.join("|"));
    await t.goto(B + "/students/");
    await t.waitForSelector("table tbody tr");
    const main = await t.innerText("main");
    check("teacher sees no phones or money", !/\+963|\$|ل\.س/.test(main));
    await t.goto(B + "/reports/?new=1");
    await t.waitForSelector('[data-testid="report-student"] option:nth-child(2)', { state: "attached" });
    const opt = await t.$$eval('[data-testid="report-student"] option', (o) => o.map((x) => x.value).filter(Boolean));
    await t.selectOption('[data-testid="report-student"]', opt[0]);
    await t.selectOption('[data-testid="mem-sura"]', "67");
    await t.fill('[data-testid="mem-from"]', "1");
    await t.fill('[data-testid="mem-to"]', "10");
    await t.fill('textarea[name="notes"]', "من جوال المعلم");
    await t.click("text=حفظ التقرير");
    await t.waitForURL(/ok=/);
    await sleep(4000);
    let got = false;
    for (let i = 0; i < 8 && !got; i++) {
      await a.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
      await sleep(4000);
      await a.goto(B + "/reports/");
      await sleep(1200);
      got = (await text(a)).includes("من جوال المعلم");
    }
    check("teacher's report reaches the manager", got);
    await a.goto(B + `/students/view/?id=${sid}`);
    await a.click('[data-testid="share-make-parent"]');
    await a.waitForSelector('[data-testid="share-link"]', { timeout: 20000 });
    const plink = (await a.textContent('[data-testid="share-link"]')).replace(/^https?:\/\/[^/]+/, B);
    const p = await newDevice(br, mock, 400);
    await p.goto(plink);
    await p.waitForSelector('[data-testid="month-report"]', { timeout: 20000 });
    check("parent link shows the monthly report", (await p.textContent('[data-testid="month-report"]')).includes("طالب الليرة"));
    check("parent link shows what is still to be paid", ((await p.textContent('[data-testid="parent-due"]').catch(() => "")) || "").includes("150,000"));

    /* ---------- the data kept on the server ---------- */
    await a.goto(B + "/settings/");
    // already signed in with the school account (a new device opens only that way)
    await a.waitForSelector('[data-testid="cloud-center"]', { timeout: 15000 });
    await a.selectOption('[data-testid="cloud-center"]', "2");
    await a.click('[data-testid="cloud-move"]');
    await a.waitForSelector('[data-testid="cloud-state"]', { timeout: 30000 });
    check("data moved to the server", mock.spaces.length === 1 && mock.snaps.get(mock.spaces[0].id).length >= 1);
    await a.goto(B + "/students/new/");
    await a.fill('input[name="name"]', "طالب بعد الخادم");
    await a.click('button[type="submit"]');
    await a.waitForURL(/students\/view/);
    let sent = false;
    for (let i = 0; i < 20 && !sent; i++) { await sleep(1000); sent = mock.log.get(mock.spaces[0].id).size > 0; }
    check("a new change is sent to the server within seconds", sent);

    // a lost phone: a new device, sign in with the school account → everything comes back
    const b = await newDevice(br, mock);
    await b.goto(B + "/login/");
    const f = b.locator("form").filter({ has: b.locator('input[name="username"]') }).filter({ hasNot: b.locator('input[name="confirm"]') });
    await f.locator('input[name="username"]').fill("boss");
    await f.locator('input[name="password"]').fill("pass1234");
    await f.locator("button").click();
    await b.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 30000 }).catch(async (e) => {
      console.log("login page says:", (await text(b)).slice(0, 400), b.errors);
      throw e;
    });
    await b.goto(B + "/students/?q=" + encodeURIComponent("طالب بعد الخادم"));
    await sleep(1500);
    check("new phone: data comes back after signing in", (await text(b)).includes("طالب بعد الخادم"));
    await b.goto(B + "/students/new/");
    await b.fill('input[name="name"]', "من الجهاز الثاني");
    await b.click('button[type="submit"]');
    await b.waitForURL(/students\/view/);
    let back = false;
    for (let i = 0; i < 25 && !back; i++) {
      await sleep(1500);
      await a.goto(B + "/students/?q=" + encodeURIComponent("من الجهاز الثاني"));
      await sleep(800);
      back = (await text(a)).includes("من الجهاز الثاني");
    }
    check("changes flow between the two devices", back);
    await a.goto(B + "/settings/");
    await a.click('[data-testid="cloud-backups"]');
    await a.waitForSelector('[data-testid="backup-list"]');
    check("kept copies are listed", (await a.$$('[data-testid="backup-list"] button')).length >= 1);

    /* ---------- centers kept apart ---------- */
    await a.goto(B + "/settings/");
    await a.waitForSelector('[data-testid="new-center"]', { timeout: 15000 });
    await a.selectOption('[data-testid="new-center"]', "1");
    await a.click('[data-testid="new-center-go"]');
    await a.waitForFunction(() => document.querySelector('[data-testid="center-current"]')?.textContent?.includes("مركز الرحمن"), null, { timeout: 30000 })
      .catch(async () => console.log("page says:", (await text(a)).slice(0, 300)));
    check("a second center opens, already signed in", (await a.textContent('[data-testid="center-current"]')).includes("مركز الرحمن") && !a.url().includes("/login"), a.url());
    await a.goto(B + "/students/new/");
    await a.fill('input[name="name"]', "طالب مركز الرحمن");
    await a.click('button[type="submit"]');
    await a.waitForURL(/students\/view/);
    // money in this center: only the manager and the accountant may receive it
    await a.goto(B + "/expenses/");
    await a.fill('input[name="description"]', "مصروف-سري-777");
    await a.fill('input[name="amount"]', "55");
    await a.locator('form').filter({ has: a.locator('input[name="description"]') }).locator('button[type="submit"]').click();
    await sleep(800);
    await a.goto(B + "/students/");
    await sleep(800);
    let body = await text(a);
    check("the new center has its own students", body.includes("طالب مركز الرحمن") && !body.includes("طالب بعد الخادم"));
    let sent1 = false;
    const c1 = mock.spaces.find((x) => x.center_id === 1);
    for (let i = 0; i < 20 && !sent1; i++) { await sleep(1000); sent1 = [...(mock.log.get(c1.id)?.values() ?? [])].some((e) => e.f); }
    check("each center is saved in its own store", !!c1 && sent1);
    // back to the first center from the menu
    await a.click('[data-testid="center-switch"] button');
    await a.click('[data-testid="center-option"]');
    await a.waitForFunction(() => document.querySelector('[data-testid="center-current"]')?.textContent?.includes("أونلاين"), null, { timeout: 30000 })
      .catch(async () => console.log("after switch:", a.url(), (await text(a)).slice(0, 300), await a.evaluate(() => JSON.stringify({ c: localStorage.getItem("academy:cloud"), m: localStorage.getItem("academy:spaces"), p: localStorage.getItem("academy:pending") })), a.errors));
    await a.goto(B + "/students/");
    await sleep(800);
    body = await text(a);
    check("switching centers shows only that center", body.includes("طالب بعد الخادم") && !body.includes("طالب مركز الرحمن"));

    // an administrator of «مركز الرحمن» only
    mock.addUser("ibr", "pass1234", "إبراهيم", ["admin", "examiner"], false, [1]);
    const c = await newDevice(br, mock);
    await c.goto(B + "/login/");
    const fc = c.locator("form").filter({ has: c.locator('input[name="username"]') }).filter({ hasNot: c.locator('input[name="confirm"]') });
    await fc.locator('input[name="username"]').fill("ibr");
    await fc.locator('input[name="password"]').fill("pass1234");
    await fc.locator("button").click();
    await c.waitForSelector('[data-testid="center-current"]', { timeout: 30000 });
    await c.goto(B + "/students/");
    await sleep(1000);
    body = await text(c);
    check("an administrator gets only his center", body.includes("طالب مركز الرحمن") && !body.includes("طالب بعد الخادم"));
    const stored = await c.evaluate(() => Object.keys(JSON.parse(localStorage.getItem("academy:spaces") || "{}")).length);
    check("nothing of the other center reaches his device", stored === 1 && (await c.$$('[data-testid="center-option"]')).length === 0);
    check("he cannot read the other center on the server", await c.evaluate(async (sp) => {
      const k = JSON.parse(localStorage.getItem("ra_cloud") || "{}").access_token;
      const r = await fetch("https://htggywpbbaceijxiixyf.supabase.co/rest/v1/rpc/academy_pull", { method: "POST", headers: { authorization: "Bearer " + k, "content-type": "application/json", apikey: "x" }, body: JSON.stringify({ p_space: sp, p_since: 0 }) });
      return r.status >= 400;
    }, mock.spaces.find((x) => x.center_id === 2).id));
    const dbHas = (pg, needle) => pg.evaluate(async (n) => {
      const key = Object.values(JSON.parse(localStorage.getItem("academy:spaces") || "{}"))[0]?.db || "academy";
      const idb = await new Promise((ok, no) => { const r = indexedDB.open("local-app-db"); r.onsuccess = () => ok(r.result); r.onerror = no; });
      const stores = [...idb.objectStoreNames];
      for (const st of stores) {
        const v = await new Promise((ok) => { const g = idb.transaction(st).objectStore(st).get(key); g.onsuccess = () => ok(g.result); g.onerror = () => ok(null); });
        if (v) return new TextDecoder().decode(v instanceof Uint8Array ? v : new Uint8Array(v.buffer ?? v)).includes(n);
      }
      return null;
    }, needle);
    check("the administrator's device holds the center's students", (await dbHas(c, "طالب مركز الرحمن")) === true);
    check("the money never reaches the administrator's device", (await dbHas(c, "مصروف-سري-777")) === false);
    check("he cannot send money to the server", await c.evaluate(async (sp) => {
      const k = JSON.parse(localStorage.getItem("ra_cloud") || "{}").access_token;
      const r = await fetch("https://htggywpbbaceijxiixyf.supabase.co/rest/v1/rpc/academy_push", { method: "POST", headers: { authorization: "Bearer " + k, "content-type": "application/json", apikey: "x" }, body: JSON.stringify({ p_space: sp, p_since: 0, p_d: "x", p_f: "y" }) });
      return r.status >= 400;
    }, c1.id));

    // the accountant of the same center gets the money
    mock.addUser("acc", "pass1234", "محاسب", ["accountant"], false, [1]);
    const d = await newDevice(br, mock);
    await d.goto(B + "/login/");
    const fd = d.locator("form").filter({ has: d.locator('input[name="username"]') }).filter({ hasNot: d.locator('input[name="confirm"]') });
    await fd.locator('input[name="username"]').fill("acc");
    await fd.locator('input[name="password"]').fill("pass1234");
    await fd.locator("button").click();
    await d.waitForSelector('[data-testid="center-current"]', { timeout: 30000 });
    await d.goto(B + "/expenses/");
    await sleep(1000);
    check("the accountant sees the center's expenses", (await text(d)).includes("مصروف-سري-777"));

    await a.goto(B + "/centers/");
    await a.waitForSelector('[data-testid="center-row"]', { timeout: 15000 });
    check("combined report lists every center", (await a.$$('[data-testid="center-row"]')).length === 2 && (await a.textContent('[data-testid="center-total"]')).includes("المجموع"));

    /* ---------- a teacher with his own account ---------- */
    await a.goto(B + th);
    await a.waitForSelector('[data-testid="teacher-acc-new"]', { timeout: 20000 });
    await a.click('[data-testid="teacher-acc-new"]');
    await a.fill('[data-testid="teacher-acc-login"]', "tch");
    await a.click('[data-testid="teacher-acc-create"]');
    await a.waitForSelector('[data-testid="teacher-new-pw"]', { timeout: 20000 });
    const pw = (await a.textContent('[data-testid="teacher-new-pw"]')).match(/كلمة المرور: ([a-z0-9]+)/)[1];
    check("the manager makes the teacher's account and links it", mock.tlinks.length === 1 && !!pw);
    const e = await newDevice(br, mock, 400);
    await e.goto(B + "/login/");
    const fe = e.locator("form").filter({ has: e.locator('input[name="username"]') }).filter({ hasNot: e.locator('input[name="confirm"]') });
    await fe.locator('input[name="username"]').fill("tch");
    await fe.locator('input[name="password"]').fill(pw);
    await fe.locator("button").click();
    let tOk = await e.waitForSelector('[data-testid="today-teacher"]', { timeout: 30000 }).then(() => true).catch(async () => { console.log("teacher login:", e.url(), (await text(e)).slice(0, 300)); return false; });
    check("the teacher signs in with his account and gets his circles", tOk);
    await e.goto(B + "/students/");
    await sleep(800);
    const tm = await e.innerText("main");
    check("his account shows his students, without phones or money", tm.includes("طالب") && !/\+963|\$|ل\.س/.test(tm));
    await a.goto(B + th);
    await a.waitForSelector('[data-testid="teacher-unlink"]', { timeout: 20000 });
    await a.click('[data-testid="teacher-unlink"]');
    await a.waitForSelector('[data-testid="teacher-acc-new"]', { timeout: 20000 });
    let gone = false;
    for (let i = 0; i < 10 && !gone; i++) {
      await e.evaluate(() => document.dispatchEvent(new Event("visibilitychange"))).catch(() => {});
      await sleep(2000);
      gone = e.url().includes("revoked");
    }
    check("unlinking removes the circles from the teacher's phone", gone, e.url());

    /* ---------- a teacher in two centers moves between them ---------- */
    await a.goto(B + th);
    await a.click('[data-testid="teacher-acc-old"]');
    await a.waitForSelector('[data-testid="teacher-acc-pick"] option:nth-child(2)', { state: "attached", timeout: 15000 });
    await a.selectOption('[data-testid="teacher-acc-pick"]', { index: 1 });
    await a.click('[data-testid="teacher-acc-link"]');
    await a.waitForSelector('[data-testid="teacher-linked"]', { timeout: 15000 });
    await a.click('[data-testid="center-switch"] button');
    await a.click('[data-testid="center-option"]');
    await a.waitForFunction(() => document.querySelector('[data-testid="center-current"]')?.textContent?.includes("مركز الرحمن"), null, { timeout: 30000 });
    await a.goto(B + "/teachers/");
    await a.click("summary:has-text(\"إضافة معلم\")");
    await a.fill('form input[name="name"]', "معلم مركز الرحمن");
    await a.locator("form").filter({ has: a.locator('input[name="name"]') }).locator('button[type="submit"]').click();
    await a.waitForURL(/teachers\/view/);
    await a.click('[data-testid="teacher-acc-old"]');
    await a.waitForSelector('[data-testid="teacher-acc-pick"] option:nth-child(2)', { state: "attached", timeout: 15000 });
    await a.selectOption('[data-testid="teacher-acc-pick"]', { index: 1 });
    await a.click('[data-testid="teacher-acc-link"]');
    await a.waitForSelector('[data-testid="teacher-linked"]', { timeout: 15000 });
    await e.goto(B + "/login/");
    const fe2 = e.locator("form").filter({ has: e.locator('input[name="username"]') }).filter({ hasNot: e.locator('input[name="confirm"]') });
    await fe2.locator('input[name="username"]').fill("tch");
    await fe2.locator('input[name="password"]').fill(pw);
    await fe2.locator("button").click();
    await e.waitForSelector('[data-testid="center-current"]', { timeout: 30000 });
    const first = await e.textContent('[data-testid="center-current"]');
    // on a phone the menu is a drawer: press the buttons directly
    await e.$eval('[data-testid="center-switch"] button', (b) => b.click());
    await e.waitForSelector('[data-testid="center-option"]', { state: "attached", timeout: 10000 });
    await e.$eval('[data-testid="center-option"]', (b) => b.click());
    const moved = await e.waitForFunction((f) => { const t = document.querySelector('[data-testid="center-current"]')?.textContent; return t && t !== f; }, first, { timeout: 30000 }).then(() => true).catch(() => false);
    check("a teacher in two centers switches between them", moved && mock.tlinks.length === 2, first);

    /* ---------- boys and girls kept apart inside a center ---------- */
    await a.goto(B + "/settings/");
    await a.waitForSelector('[data-testid="split-box"]', { timeout: 15000 });
    await a.click('[data-testid="split-box"] summary');
    await a.click('[data-testid="split-female"]');
    await a.waitForFunction(() => document.querySelector('[data-testid="center-current"]')?.textContent?.includes("إناث"), null, { timeout: 30000 });
    check("the manager marks the center's data as the girls' section", (await a.textContent('[data-testid="center-current"]')).includes("مركز الرحمن — إناث"));
    await a.waitForSelector('[data-testid="new-center"]', { timeout: 15000 });
    await a.selectOption('[data-testid="new-center"]', "1:male");
    await a.click('[data-testid="new-center-go"]');
    await a.waitForFunction(() => document.querySelector('[data-testid="center-current"]')?.textContent?.includes("ذكور"), null, { timeout: 30000 });
    check("the boys' section starts as its own store", mock.spaces.filter((x) => x.center_id === 1).length === 2);
    mock.addUser("girls", "pass1234", "إدارية الإناث", ["admin"], false, ["1:female"]);
    const g = await newDevice(br, mock);
    await g.goto(B + "/login/");
    const fg = g.locator("form").filter({ has: g.locator('input[name="username"]') }).filter({ hasNot: g.locator('input[name="confirm"]') });
    await fg.locator('input[name="username"]').fill("girls");
    await fg.locator('input[name="password"]').fill("pass1234");
    await fg.locator("button").click();
    await g.waitForSelector('[data-testid="center-current"]', { timeout: 30000 });
    check("an administrator of the girls' section gets only that section", (await g.textContent('[data-testid="center-current"]')).includes("إناث") && (await g.$$('[data-testid="center-option"]')).length === 0);

    // the public website: its registration requests and settings (supabase/013_site.sql)
    mock.site.reqs.push({ id: 1, created_at: new Date().toISOString(), name: "طالب من الموقع", age: 10, gender: "m", phone: "905551112233", country: "تركيا", program: "hifz", plan: 12, pref_time: "مساءً", pay_method: null, email: "student@gmail.com", notes: null, lang: "ar", status: "new", staff_note: null });
    await a.goto(B + "/site/");
    await a.waitForSelector('[data-testid="requests"]', { timeout: 20000 });
    body = await text(a);
    check("the website's registration requests are listed in the academy", body.includes("طالب من الموقع") && body.includes("الحفظ الغيبي") && body.includes("student@gmail.com") && body.includes("خارج سوريا"));
    await a.selectOption('[data-testid="req-status"]', "contacted");
    await a.waitForFunction(() => document.body.innerText.includes("تم تحديث الحالة"), null, { timeout: 15000 });
    check("a request's state is saved", mock.site.reqs[0].status === "contacted");
    await a.click('[data-testid="tab-settings"]');
    await a.locator('[data-testid="plan-usd"]').first().fill("25");
    await a.click('[data-testid="site-save"]');
    await a.waitForFunction(() => document.body.innerText.includes("تم الحفظ"), null, { timeout: 15000 });
    check("the website's prices are changed from the academy", mock.site.config?.prices?.syria?.[0]?.usd === 25 && mock.site.config?.prices?.world?.[2]?.usd === 40 && mock.site.config?.extra?.qiraat === 10);

    const errs = [...a.errors, ...b.errors, ...t.errors, ...p.errors, ...c.errors, ...d.errors, ...e.errors, ...g.errors];
    check("no page errors", errs.length === 0, errs.slice(0, 3).join(" | "));
  } catch (e) {
    console.error("✗ crashed:", e.message);
    failed++;
  } finally {
    await br.close();
    srv.kill();
  }
  console.log(failed ? `\n${failed} test(s) failed` : "\nall tests passed");
  process.exit(failed ? 1 : 0);
}
main();
