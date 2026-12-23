import { useEffect, useLayoutEffect, useState } from "react";
import { loadQuran, pageOf, pageWordCount, suraLen, suraPages } from "./quran";
import { migrateToPages, setPageHelpers, setSuraPages, useStore } from "./store";
import { HifzPage, HistoryPage, HomePage, TestMePage, WeakPage } from "./home";
import { IndexPage, ReaderPage, SearchPage } from "./mushaf";
import { RecitePage, RecitePagePage, ResultPage, SetupPage } from "./recite";
import { Onboarding } from "./extras";
import { BadgesPage, StatsPage, TestSummaryPage, useBadgeWatcher } from "./progress";
import { TajweedPage } from "./mushaf";
import { KhatmaPage, PlanPage } from "./plans";
import { SchoolPage, useDailySync } from "./school";
import { ayahIndex } from "./quran";
import { FONT_SIZES, SettingsPage } from "./settings";
import { Icon, ToastHost, go } from "./ui";
import { EN, L, LOCALE } from "./i18n";

function useHash() {
  const [h, setH] = useState(location.hash || "#/");
  useEffect(() => {
    const f = () => setH(location.hash || "#/");
    addEventListener("hashchange", f);
    return () => removeEventListener("hashchange", f);
  }, []);
  return h;
}

const clamp = (v: number, lo: number, hi: number) => (Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : lo);

export default function App() {
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const hash = useHash();
  useDailySync();
  const font = useStore((s) => s.settings.font);
  useLayoutEffect(() => {
    document.documentElement.style.setProperty("--q-size", FONT_SIZES[font] + "px");
  }, [font]);
  const theme = useStore((s) => s.settings.theme);
  useLayoutEffect(() => {
    const mq = matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      const dark = theme === "dark" || (theme === "auto" && mq.matches);
      document.documentElement.classList.toggle("dark", dark);
      document.querySelector('meta[name="theme-color"]')?.setAttribute("content", dark ? "#0c1512" : "#064e3b");
    };
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, [theme]);
  useEffect(() => {
    loadQuran().then(
      () => {
        setPageHelpers(pageOf, pageWordCount);
        setSuraPages(suraPages);
        migrateToPages(suraPages);
        setReady(true);
      },
      () => setFailed(true),
    );
  }, []);
  useEffect(() => {
    if (!hash.startsWith("#/read/")) scrollTo(0, 0);
  }, [hash]);

  if (failed)
    return (
      <div className="grid min-h-dvh place-items-center p-8 text-center">
        <div>
          <p className="mb-4">{L("تعذّر تحميل نص المصحف. أعد فتح التطبيق.", "Could not load the Quran text. Open the app again.")}</p>
          <button className="btn-primary" onClick={() => location.reload()}>
            {L("إعادة المحاولة", "Try again")}
          </button>
        </div>
      </div>
    );
  if (!ready)
    return (
      <div className="pattern-bg grid min-h-dvh place-items-center text-white">
        <div className="text-center">
          <div className="text-3xl font-bold">{L("رفيق الحفظ", "Rafiq al-Hifz")}</div>
          <div className="mt-2 text-sm text-gold-100/80">{L("جارٍ التحميل…", "Loading…")}</div>
        </div>
      </div>
    );

  const parts = hash.replace(/^#\/?/, "").split("/");
  const [route, ...args] = parts;
  let page: React.ReactNode;
  let tab = "";
  switch (route) {
    case "index":
      page = <IndexPage />;
      tab = "index";
      break;
    case "read": {
      const p = clamp(+args[0], 1, 604);
      page = <ReaderPage page={p} focus={args[1] !== undefined ? clamp(+args[1], 0, 6235) : undefined} />;
      tab = "index";
      break;
    }
    case "search":
      page = <SearchPage />;
      tab = "index";
      break;
    case "setup":
      page = <SetupPage key={hash} sura={args[0] !== undefined ? clamp(+args[0], 0, 113) : undefined} from={args[1] !== undefined ? +args[1] : undefined} />;
      tab = "setup";
      break;
    case "recite": {
      const s = clamp(+args[0], 0, 113);
      const n = suraLen(s);
      const f = clamp(+args[1], 1, n);
      const t = clamp(+args[2], f, n);
      const v = args[4] === "follow" || args[4] === "test" ? args[4] : "hide";
      page = <RecitePage key={hash} a0={ayahIndex(s, f)} a1={ayahIndex(s, t)} mode={args[3] === "self" ? "self" : "voice"} variant={v} />;
      break;
    }
    case "rp": {
      const pg = clamp(+args[0], 1, 604);
      page = <RecitePagePage key={hash} page={pg} mode={args[1] === "self" ? "self" : "voice"} variant={args[2] === "follow" ? "follow" : "hide"} />;
      break;
    }
    case "khatma":
      page = <KhatmaPage />;
      tab = "home";
      break;
    case "plan":
      page = <PlanPage />;
      tab = "hifz";
      break;
    case "stats":
      page = <StatsPage />;
      tab = "home";
      break;
    case "badges":
      page = <BadgesPage />;
      tab = "home";
      break;
    case "testsum":
      page = <TestSummaryPage />;
      tab = "setup";
      break;
    case "tajweed":
      page = <TajweedPage />;
      tab = "index";
      break;
    case "school":
      page = <SchoolPage view={args[0]} id={args[1]} />;
      tab = "home";
      break;
    case "result":
      page = <ResultPage id={args[0]} />;
      tab = "home";
      break;
    case "hifz":
      page = <HifzPage key={hash} juz={args[0] ? clamp(+args[0], 1, 30) : undefined} />;
      tab = "hifz";
      break;
    case "test":
      page = <TestMePage />;
      tab = "setup";
      break;
    case "weak":
      page = <WeakPage />;
      tab = "hifz";
      break;
    case "history":
      page = <HistoryPage />;
      tab = "home";
      break;
    case "settings":
      page = <SettingsPage key={hash} sub={args[0]} />;
      tab = "settings";
      break;
    default:
      page = <HomePage />;
      tab = "home";
  }
  return (
    <div className="mx-auto min-h-dvh max-w-lg">
      {page}
      {route !== "recite" && route !== "rp" && route !== "read" && <Nav tab={tab} />}
      <ToastHost />
      <Onboarding />
    </div>
  );
}

function Nav({ tab }: { tab: string }) {
  const items = [
    ["home", "#/", "home", L("الرئيسية", "Home")],
    ["index", "#/index", "book", L("المصحف", "Mushaf")],
    ["setup", "#/setup", "mic", L("تسميع", "Recite")],
    ["hifz", "#/hifz", "star", L("حفظي", "My hifz")],
    ["settings", "#/settings", "gear", L("الإعدادات", "Settings")],
  ];
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 mx-auto max-w-lg border-t border-stone-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
      <div className="grid grid-cols-5">
        {items.map(([k, h, ic, l]) =>
          k === "setup" ? (
            <button key={k} onClick={() => go(h)} className="relative flex flex-col items-center pb-2" aria-label={l}>
              <span className={`-mt-5 grid size-14 place-items-center rounded-full text-white shadow-lg ring-4 ring-white ${tab === k ? "bg-gold-500" : "bg-brand-700"}`}>
                <Icon name={ic} className="size-7" />
              </span>
              <span className={`text-[11px] font-bold ${tab === k ? "text-gold-700" : "text-stone-500"}`}>{l}</span>
            </button>
          ) : (
            <button key={k} onClick={() => go(h)} className={`flex flex-col items-center gap-0.5 py-2 text-[11px] font-bold ${tab === k ? "text-brand-700" : "text-stone-400"}`}>
              <Icon name={ic} className="size-6" />
              {l}
            </button>
          ),
        )}
      </div>
    </nav>
  );
}
