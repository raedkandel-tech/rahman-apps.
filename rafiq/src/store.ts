import { useSyncExternalStore } from "react";
import { DAY, newPage, review, spread, startOfDay as sod, pageScores, type PageRec } from "./srs";

export type Mistake = { ayah: number; i: number; st: "err" | "skip" | "hint"; said?: string };
export type Session = {
  id: string;
  at: number;
  sura: number;
  from: number; // ayah index
  to: number; // ayah index (inclusive)
  mode: "voice" | "self";
  /** hide (from memory), follow (reading along), test (test me) */
  variant?: "hide" | "follow" | "test";
  /** words per mushaf page with their result, to update the page reviews */
  pages?: Record<number, number>;
  total: number;
  ok: number;
  err: number;
  skip: number;
  hint: number;
  secs: number;
  mistakes: Mistake[];
};
export type HifzRec = { box: number; due: number; last: number; best: number; memorized?: boolean };
export type Settings = {
  name: string;
  font: number; // 0..4
  reciter: string;
  tolerance: 0 | 1 | 2;
  /** how closely the listening checks the words: 0 strict, 1 normal (default), 2 lenient */
  precision?: 0 | 1 | 2;
  /** how the recitation starts from the mushaf: by voice or by oneself, ayat hidden or shown */
  reciteMode?: "voice" | "self";
  reciteShow?: "hide" | "follow";
  tolV2?: boolean;
  stopOnError: boolean;
  firstWord: boolean;
  sound: boolean;
  vibrate: boolean;
  dailyGoal: number; // ayahs a day to recite
  /** speech engine: an on-device Quran model, or the phone's own service */
  engine: "rafiq-quran-asr-tiny" | "rafiq-quran-asr" | "device";
  /** which listening engine recites: Google's (fast, needs internet; the phone's engine when offline) or always the phone's */
  listen: "fast" | "phone";
  /** keep a recording of each recitation to listen to afterwards */
  record: boolean;
  /** colour the tajweed rules in the mushaf */
  tajweed: boolean;
  /** hidden words: show nothing, or a faint first letter as a hint */
  peek: "none" | "letter";
  theme: "light" | "dark" | "auto";
  /** most page reviews a day (new memorized pages are spread to keep under it) */
  perDay: number;
  /** listening: repeat each ayah, repeat the whole range (0 = endless), speed */
  play: { each: number; all: number; rate: number; gap?: number };
};
/** reading the whole Quran in a number of days */
export type Khatma = { start: number; days: number; from: number; pos: number; done: number };
/** memorizing a list of ayah ranges in order, a few ayat a day */
export type HifzPlan = { segs: [number, number][]; per: number; done: number; start: number; label: string };
export type State = {
  v: 1;
  settings: Settings;
  lastRead: { ayah: number; page: number; at: number } | null;
  bookmarks: { ayah: number; at: number }[];
  sessions: Session[];
  hifz: Record<number, HifzRec>;
  /** how often each word was missed: "ayah:word" -> count */
  weak: Record<string, number>;
  /** spaced review per mushaf page (1..604) */
  pages: Record<number, PageRec>;
  /** achievements earned: id -> time */
  badges: Record<string, number>;
  /** pages migrated from the per-sura list (once) */
  migrated?: boolean;
  khatma?: Khatma | null;
  plan?: HifzPlan | null;
  /** pages read in the mushaf: day start -> page numbers */
  reads?: Record<number, number[]>;
};

const KEY = "rafiq:v1";
const DEFAULT: State = {
  v: 1,
  settings: { name: "", font: 2, reciter: "Husary_128kbps", tolerance: 2, stopOnError: false, firstWord: false, sound: true, vibrate: true, dailyGoal: 10, engine: "rafiq-quran-asr-tiny", listen: "fast", record: true, tajweed: false, peek: "none", theme: "auto", perDay: 10, play: { each: 1, all: 1, rate: 1 } },
  lastRead: null,
  bookmarks: [],
  sessions: [],
  hifz: {},
  weak: {},
  pages: {},
  badges: {},
  khatma: null,
  plan: null,
  reads: {},
};

function load(): State {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const s = JSON.parse(raw);
      // v2: "memorization only" (lenient) became the default; move users still on the old default
      if (s.settings && s.settings.tolerance === 1 && !s.settings.tolV2) s.settings.tolerance = 2;
      if (s.settings) s.settings.tolV2 = true;
      return { ...DEFAULT, ...s, settings: { ...DEFAULT.settings, ...(s.settings || {}) } };
    }
  } catch {
    /* empty */
  }
  return structuredClone(DEFAULT);
}

let state = load();
const subs = new Set<() => void>();
export const getState = () => state;
export function setState(f: (s: State) => State | void) {
  const draft = structuredClone(state);
  const r = f(draft);
  state = r || draft;
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* storage full or blocked */
  }
  subs.forEach((s) => s());
}
export function useStore<T>(sel: (s: State) => T): T {
  return useSyncExternalStore(
    (cb) => {
      subs.add(cb);
      return () => subs.delete(cb);
    },
    () => sel(state),
  );
}
export const setSetting = <K extends keyof Settings>(k: K, v: Settings[K]) =>
  setState((s) => {
    s.settings[k] = v;
  });

// ---------- review schedule (spaced repetition, per sura) ----------
export const INTERVALS = [1, 2, 4, 7, 14, 30, 60]; // days
export const startOfDay = (t = Date.now()) => {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};

export function recordSession(sess: Session) {
  setState((s) => {
    s.sessions.unshift(sess);
    if (s.sessions.length > 300) s.sessions.length = 300;
    const pct = sess.total ? (sess.ok / sess.total) * 100 : 0;
    const r = s.hifz[sess.sura] || { box: 0, due: 0, last: 0, best: 0 };
    if (pct >= 90) r.box = Math.min(r.box + 1, INTERVALS.length - 1);
    else if (pct < 70) r.box = 0;
    r.last = sess.at;
    r.best = Math.max(r.best, Math.round(pct));
    r.due = startOfDay(sess.at) + INTERVALS[r.box] * DAY;
    s.hifz[sess.sura] = r;
    if (s.plan && sess.variant !== "follow" && pct >= 80) s.plan = advancePlan(s.plan, sess.from, sess.to);
    for (const m of sess.mistakes) if (m.st !== "hint") s.weak[`${m.ayah}:${m.i}`] = (s.weak[`${m.ayah}:${m.i}`] || 0) + 1;
    // page reviews: only recitation from memory counts (not reading along)
    if (sess.variant !== "follow" && sess.pages) {
      const bad = new Map<number, number>();
      for (const m of sess.mistakes) {
        const pg = pageOfAyah(m.ayah);
        bad.set(pg, (bad.get(pg) || 0) + (m.st === "hint" ? 0.5 : 1));
      }
      for (const [pk, n] of Object.entries(sess.pages)) {
        const pg = +pk;
        // a page counts once most of it was recited
        if (n < 8 && n < (pageWordCount(pg) * 0.6)) continue;
        const pct = ((n - (bad.get(pg) || 0)) / n) * 100;
        const r = s.pages[pg] || newPage(sod(sess.at));
        s.pages[pg] = review({ ...r, mem: true }, pct, sess.at);
      }
    }
  });
}

/** remove recitations from the log (ids, or all). The memorization progress stays. */
export function deleteSessions(ids: string[] | "all") {
  setState((s) => {
    s.sessions = ids === "all" ? [] : s.sessions.filter((x) => !ids.includes(x.id));
  });
}

// ----- page helpers (set by the app once the Quran data is loaded) -----
let pageOfAyah: (a: number) => number = () => 1;
let pageWordCount: (p: number) => number = () => 100;
export function setPageHelpers(of: (a: number) => number, words: (p: number) => number) {
  pageOfAyah = of;
  pageWordCount = words;
}
export { pageScores };

/** mark pages as memorized (or not); new ones are spread over the coming days */
export function setPagesMemorized(pages: number[], on: boolean) {
  setState((s) => {
    if (!on) {
      for (const p of pages) if (s.pages[p]) s.pages[p].mem = false;
      return;
    }
    const fresh = pages.filter((p) => !s.pages[p]);
    const days = spread(Object.values(s.pages).filter((r) => r.mem).map((r) => r.due), fresh.length, s.settings.perDay);
    fresh.forEach((p, k) => (s.pages[p] = newPage(days[k])));
    for (const p of pages) s.pages[p].mem = true;
  });
}
/** move the per-sura list of an older version onto pages (once) */
export function migrateToPages(suraPages: (sura: number) => number[]) {
  const st = getState();
  if (st.migrated) return;
  const list = Object.entries(st.hifz)
    .filter(([, r]) => r.memorized)
    .flatMap(([k]) => suraPages(+k));
  setState((s) => {
    s.migrated = true;
  });
  if (list.length) setPagesMemorized([...new Set(list)], true);
}
export function earn(id: string) {
  if (getState().badges[id]) return false;
  setState((s) => {
    s.badges[id] = Date.now();
  });
  return true;
}
export { DAY };
export function setMemorized(sura: number, on: boolean) {
  setState((s) => {
    const r = s.hifz[sura] || { box: 0, due: startOfDay() + DAY, last: 0, best: 0 };
    r.memorized = on;
    if (on && !r.due) r.due = startOfDay() + DAY;
    s.hifz[sura] = r;
  });
  setPagesMemorized(suraPagesOf(sura), on);
}
let suraPagesOf: (s: number) => number[] = () => [];
export const setSuraPages = (f: (s: number) => number[]) => (suraPagesOf = f);
export const isDue = (r: HifzRec | undefined) => !!r && (r.memorized || r.last > 0) && r.due <= startOfDay() + DAY - 1;

export function toggleBookmark(ayah: number) {
  setState((s) => {
    const i = s.bookmarks.findIndex((b) => b.ayah === ayah);
    if (i >= 0) s.bookmarks.splice(i, 1);
    else s.bookmarks.unshift({ ayah, at: Date.now() });
  });
}

export function exportBackup() {
  return JSON.stringify({ app: "rafiq-alhifz", ...state });
}
export function importBackup(text: string) {
  const s = JSON.parse(text);
  if (s.app !== "rafiq-alhifz" || !s.settings) throw new Error("bad file");
  delete s.app;
  setState(() => ({ ...DEFAULT, ...s, settings: { ...DEFAULT.settings, ...s.settings } }));
}
export function resetAll() {
  setState(() => structuredClone(DEFAULT));
}

// ---------- memorization plan ----------
/** position of an ayah in the plan's order (-1 if not in it) */
export function planIndex(p: HifzPlan, ayah: number) {
  let k = 0;
  for (const [a, b] of p.segs) {
    if (ayah >= a && ayah <= b) return k + ayah - a;
    k += b - a + 1;
  }
  return -1;
}
export const planTotal = (p: HifzPlan) => p.segs.reduce((n, [a, b]) => n + b - a + 1, 0);
/** today's new portion: the next ayat in order, kept inside one segment (one sura) */
export function planPortion(p: HifzPlan): [number, number] | null {
  let k = p.done;
  for (const [a, b] of p.segs) {
    const len = b - a + 1;
    if (k < len) return [a + k, Math.min(b, a + k + p.per - 1)];
    k -= len;
  }
  return null;
}
export function advancePlan(p: HifzPlan, from: number, to: number): HifzPlan {
  const cur = planPortion(p);
  if (!cur || from > cur[0] || to < cur[0]) return p;
  const end = planIndex(p, Math.min(to, cur[1]));
  return end >= p.done ? { ...p, done: end + 1 } : p;
}
export function setPlan(p: HifzPlan | null) {
  setState((s) => {
    s.plan = p;
  });
}

// ---------- reading (khatma) ----------
export function setKhatma(k: Khatma | null) {
  setState((s) => {
    s.khatma = k;
  });
}
/** today's portion of the khatma: pages [a..b] and whether it is done */
export function khatmaToday(k: Khatma, now = Date.now()) {
  const per = Math.ceil(604 / k.days);
  const day = Math.max(0, Math.floor((startOfDay(now) - k.start) / DAY));
  const end = Math.min(604, k.from - 1 + per * (day + 1));
  const behind = Math.max(0, k.from - 1 + per * day - (k.pos - 1));
  return { per, day: day + 1, from: k.pos, to: end, done: k.pos > end, behind, left: Math.max(0, end - k.pos + 1) };
}
/** a page was read in the mushaf */
export function markRead(page: number) {
  setState((s) => {
    const d = startOfDay();
    const r = (s.reads ||= {});
    const list = (r[d] ||= []);
    if (!list.includes(page)) list.push(page);
    for (const k of Object.keys(r)) if (+k < d - 90 * DAY) delete r[+k];
    const k = s.khatma;
    if (k && page === k.pos) {
      k.pos++;
      if (k.pos > 604) {
        k.done++;
        k.pos = 1;
        k.from = 1;
        k.start = d + DAY;
      }
    }
  });
}
