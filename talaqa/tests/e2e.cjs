// Browser test for «طلاقة»: the fluency course, the speaking report, the review deck, hiding Arabic and
// the Google backup. Speech recognition and the server are stood in for.
// Run: npm run build && node tests/e2e.cjs
const { chromium } = require("playwright");
const { spawn } = require("child_process");
const path = require("path");

const PORT = 3000 + Math.floor(Math.random() * 900);
const B = `http://localhost:${PORT}`;
const CLOUD = "https://htggywpbbaceijxiixyf.supabase.co";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failed = 0;
const check = (name, ok, extra = "") => { console.log(`${ok ? "✓" : "✗"} ${name}${extra ? "  — " + extra : ""}`); if (!ok) failed++; };

// a speech recogniser that "hears" window.__say
const FAKE_MIC = () => {
  window.__say = "";
  class Rec {
    start() {
      this.stopped = false;
      setTimeout(() => {
        const r = [Object.assign([{ transcript: window.__say }], { isFinal: true })];
        this.onresult && this.onresult({ results: r });
        if (!this.continuous) setTimeout(() => this.onend && this.onend(), 50);
      }, 250);
    }
    stop() { if (this.stopped) return; this.stopped = true; setTimeout(() => this.onend && this.onend(), 30); }
    abort() { this.stop(); }
  }
  window.webkitSpeechRecognition = Rec;
  window.SpeechRecognition = Rec;
};

function makeCloud() {
  const store = new Map(); let puts = 0; const deny = new Set();
  const mk = (id, email, name) => ({ id, email, aud: "authenticated", role: "authenticated", app_metadata: { provider: "google" }, user_metadata: { full_name: name }, identities: [] });
  const users = { learner: mk("11111111-2222-3333-4444-555555555555", "learner@gmail.com", "Ahmad Saleh"), stranger: mk("99999999-2222-3333-4444-555555555555", "stranger@gmail.com", "Stranger") };
  const session = (who) => ({ access_token: "tok-" + who, refresh_token: "ref-" + who, expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, token_type: "bearer", user: users[who] });
  return {
    puts: () => puts, store, deny,
    async handle(route) {
      const req = route.request(), u = new URL(req.url()), p = u.pathname;
      const json = (b, status = 200) => route.fulfill({ status, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(b) });
      if (req.method() === "OPTIONS") return route.fulfill({ status: 200, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" } });
      if (p === "/auth/v1/authorize") return route.fulfill({ status: 302, headers: { location: `${u.searchParams.get("redirect_to")}&code=abc123` } });
      const body = req.postDataJSON?.() ?? {};
      const who = ((req.headers()["authorization"] || "").match(/tok-(\w+)/) || [])[1];
      if (p === "/auth/v1/token") {
        if (u.searchParams.get("grant_type") === "password") {
          const w = (body.email || "").split("@")[0];
          return users[w] && body.password === "secret1" ? json(session(w)) : json({ error: "invalid_grant", error_description: "Invalid login credentials" }, 400);
        }
        return json(session("learner"));
      }
      if (p === "/auth/v1/user") return json(users[who] || users.learner);
      if (p === "/auth/v1/logout") return route.fulfill({ status: 204 });
      if (p === "/rest/v1/rpc/my_access") return json({ ok: who === "learner" && !deny.has(who), name: "" });
      if (p === "/rest/v1/rpc/app_backup_put") { puts++; store.set(body.p_app, body.p_data); return json(new Date().toISOString()); }
      if (p === "/rest/v1/rpc/app_backup_get") return json(store.has(body.p_app) ? [{ data: store.get(body.p_app), updated_at: new Date().toISOString() }] : []);
      return json({ message: "not mocked " + p }, 404);
    },
  };
}

async function main() {
  const srv = spawn("npx", ["vite", "preview", "--port", String(PORT), "--strictPort"], { cwd: path.join(__dirname, ".."), stdio: "ignore" });
  const br = await chromium.launch();
  const errors = [];
  try {
    for (let i = 0; i < 60; i++) { try { await fetch(B); break; } catch { await sleep(300); } }
    const cloud = makeCloud();
    const ctx = await br.newContext({ viewport: { width: 400, height: 860 } });
    await ctx.addInitScript(FAKE_MIC);
    await ctx.route(CLOUD + "/**", (r) => cloud.handle(r));
    const p = await ctx.newPage();
    p.on("pageerror", (e) => errors.push(e.message));
    const say = (txt) => p.evaluate((x) => (window.__say = x), txt);
    const state = () => p.evaluate(() => JSON.parse(localStorage.getItem("talaqa:v1")));

    // start
    await p.goto(B + "/");
    await p.waitForSelector('[data-testid="access-gate"]');
    check("the app opens only with an account", await p.isVisible('[data-testid="gate-google"]') && !(await p.isVisible("text=لنبدأ")));
    await p.fill('[data-testid="gate-login"]', "stranger");
    await p.fill('[data-testid="gate-password"]', "secret1");
    await p.click('[data-testid="gate-submit"]');
    await p.waitForSelector('[data-testid="gate-msg"]');
    check("an account without this app is refused", (await p.innerText('[data-testid="gate-msg"]')).includes("غير مصرّح"));
    await p.fill('[data-testid="gate-login"]', "learner");
    await p.fill('[data-testid="gate-password"]', "wrong!!");
    await p.click('[data-testid="gate-submit"]');
    await p.waitForFunction(() => document.querySelector('[data-testid="gate-msg"]')?.textContent?.includes("غير صحيحة"));
    check("a wrong password is refused", true);
    await p.fill('[data-testid="gate-password"]', "secret1");
    await p.click('[data-testid="gate-submit"]');
    await p.waitForSelector("text=الطلاقة في 30 يوماً");
    check("the 30-day course is on the home screen", true);

    // day 1: learn → phrases join the review deck
    await p.goto(B + "/#/lesson/fluency/fl-01/learn");
    await p.click("text=ابدأ التعلّم");
    for (let i = 0; i < 8; i++) await p.click("button.btn-primary.flex-1");
    await p.waitForSelector("[data-share-result]", { timeout: 10000 }).catch(() => {});
    const s1 = await state();
    check("learned phrases go to the review deck", Object.keys(s1.cards || {}).length === 8, String(Object.keys(s1.cards || {}).length));

    // shadowing: the mic opens by itself after the voice
    await p.goto(B + "/#/lesson/fluency/fl-01/shadow");
    await p.click("text=ابدأ");
    for (let i = 0; i < 6; i++) {
      const line = await p.innerText('[data-testid="shadow-line"]');
      await say(line);
      await p.click('[data-testid="shadow-go"]');
      await p.waitForSelector("text=%", { timeout: 20000 });
      if (i === 0) check("shadowing scores the repeat", (await p.innerText("main, body")).includes("100%"));
      await p.click('[data-testid="shadow-next"]');
    }
    await p.waitForSelector("[data-share-result]", { timeout: 10000 });
    check("shadowing step completes", (await state()).done["fl-01:shadow"] !== undefined);

    // three speaking rounds with the report
    await p.goto(B + "/#/lesson/fluency/fl-01/talk");
    await p.click('[data-testid="talk-start"]');
    const speech = "Hi, I'm Ahmad. I'm originally from Syria, but um I've been living abroad for a while. These days I'm mostly focused on teaching, and on top of that I write. What keeps me going is learning. In my free time I'm really into long walks. However, I also love novels, that's why I studied literature. What about you?";
    await say(speech);
    for (let r = 0; r < 3; r++) {
      await p.click('[data-testid="talk-mic"]');
      await sleep(r === 0 ? 30500 : 7000);
      await p.click('[data-testid="talk-mic"]');
      await p.waitForSelector('[data-testid="analysis"]', { timeout: 10000 });
      if (r === 0) {
        const txt = await p.innerText('[data-testid="analysis"]');
        const wpm = Number((txt.match(/(\d+)\s*\n?\s*كلمة\/دقيقة/) || [])[1]);
        check("report measures words per minute", wpm > 80 && wpm < 160, String(wpm));
        check("report counts fillers", /um \/ uh/.test(txt));
        check("report finds the lesson phrases", (await p.locator('[data-testid="analysis"] .bg-emerald-100').count()) >= 3);
        check("report finds linking words", /on top of that|however|that's why/i.test(txt));
      }
      await p.click(r < 2 ? '[data-testid="talk-next"]' : '[data-testid="talk-done"]');
    }
    await p.waitForSelector("[data-share-result]", { timeout: 10000 }).catch(() => {});
    const s2 = await state();
    check("speaking rounds saved for the chart", (s2.talks || []).length === 3 && s2.done["fl-01:talk"] !== undefined, String((s2.talks || []).length));
    check("faster rounds show higher speed", s2.talks[2].wpm > s2.talks[0].wpm, `${s2.talks[0].wpm} → ${s2.talks[2].wpm}`);

    // free speaking in the old courses now has the report too
    await p.goto(B + "/#/lesson/talk/c2-1/speak");
    await say("Time is not money; time is life. Money lost can be earned again, however a moment lost is lost forever. That's why we must use it wisely.");
    await p.click("button.listening, button.bg-rose-400");
    await sleep(1500);
    await p.click("button.listening, button.bg-rose-400");
    await sleep(500);
    await p.click("text=قارن بإجابة نموذجية");
    check("free speaking shows the report", await p.isVisible('[data-testid="analysis"]'));

    // progress chart
    await p.goto(B + "/#/profile");
    check("fluency chart on the progress page", await p.isVisible('[data-testid="fluency-chart"]'));

    // review: make two cards due today
    await p.evaluate(() => {
      const s = JSON.parse(localStorage.getItem("talaqa:v1"));
      const keys = Object.keys(s.cards).slice(0, 2);
      for (const k of keys) s.cards[k].due = "2000-01-01";
      localStorage.setItem("talaqa:v1", JSON.stringify(s));
    });
    await p.goto(B + "/?r=1#/");
    await p.reload();
    await p.waitForSelector('[data-testid="review-link"]');
    check("home shows today's review", (await p.innerText('[data-testid="review-link"]')).includes("2"));
    await p.click('[data-testid="review-link"]');
    await p.click('[data-testid="review-show"]');
    await p.click('[data-testid="review-yes"]');
    await p.click('[data-testid="review-show"]');
    await p.click('[data-testid="review-no"]');
    await p.waitForSelector('[data-testid="review-done"]');
    const s3 = await state();
    const boxes = Object.values(s3.cards).map((c) => c.box);
    check("review moves cards by result", boxes.includes(1) && !Object.values(s3.cards).some((c) => c.due === "2000-01-01"));

    // hide the Arabic translation
    await p.goto(B + "/#/settings");
    await p.click("text=إخفاء الترجمة العربية");
    check("hide-Arabic setting", await p.evaluate(() => document.documentElement.classList.contains("hide-ar")));
    await p.goto(B + "/#/lesson/fluency/fl-02/learn");
    await p.click("text=ابدأ التعلّم");
    const blur = await p.$eval(".tr", (e) => getComputedStyle(e).filter);
    await p.click(".tr");
    const after = await p.$eval(".tr", (e) => getComputedStyle(e).filter);
    check("translation is blurred until tapped", blur.includes("blur") && after === "none", `${blur} / ${after}`);

    // Google: link, then the progress travels to a new phone
    check("signing in links the automatic backup", cloud.puts() >= 1 && cloud.store.has("talaqa"), String(cloud.puts()));
    const before = cloud.puts();
    await p.goto(B + "/#/settings");
    await p.goto(B + "/#/lesson/fluency/fl-02/learn");
    await p.click("text=ابدأ التعلّم");
    for (let i = 0; i < 8; i++) await p.click("button.btn-primary.flex-1");
    await sleep(9500);
    check("a new lesson is saved by itself", cloud.puts() > before, `${before} → ${cloud.puts()}`);

    const ctx2 = await br.newContext({ viewport: { width: 400, height: 860 } });
    await ctx2.addInitScript(FAKE_MIC);
    await ctx2.route(CLOUD + "/**", (r) => cloud.handle(r));
    const q = await ctx2.newPage();
    q.on("pageerror", (e) => errors.push("B: " + e.message));
    await q.goto(B + "/");
    await q.click('[data-testid="gate-google"]');
    await q.waitForSelector('[data-testid="cloud-toast"]', { timeout: 20000 });
    const sB = await q.evaluate(() => JSON.parse(localStorage.getItem("talaqa:v1")));
    check("new phone: progress back after Google sign-in", sB.started && sB.done["fl-02:learn"] && (sB.talks || []).length >= 3);
    await ctx2.close();

    // every page of the course opens
    for (const u of ["fl-15", "fl-30"]) for (const k of ["learn", "shadow", "talk", "speak"]) {
      await p.goto(`${B}/#/lesson/fluency/${u}/${k}`);
      await sleep(300);
    }
    await p.goto(B + "/#/p/fluency");
    await sleep(500);
    check("course home opens on week 1", (await p.innerText("body")).includes("الأسبوع 1"));
    // the account is stopped (or the app taken off it): the app closes at the next opening
    cloud.deny.add("learner");
    await p.reload();
    await p.waitForSelector('[data-testid="access-gate"]', { timeout: 10000 }).catch(() => {});
    check("a stopped account is locked out at the next opening", await p.isVisible('[data-testid="access-gate"]'));
    check("no page errors", errors.length === 0, errors.slice(0, 3).join(" | "));
  } finally {
    await br.close();
    srv.kill();
  }
  console.log(failed ? `${failed} failed` : "all tests passed");
  process.exit(failed ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(1); });
