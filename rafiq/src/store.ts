import { useSyncExternalStore } from "react";

export type Mistake = { ayah: number; i: number; st: "err" | "skip" | "hint"; said?: string };
export type Session = {
  id: string;
  at: number;
  sura: number;
  from: number; // ayah index
  to: number; // ayah index (inclusive)
  mode: "voice" | "self";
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
  stopOnError: boolean;
  firstWord: boolean;
  sound: boolean;
  vibrate: boolean;
  dailyGoal: number; // ayahs a day to recite
  /** speech engine: an on-device Quran model, or the phone's own service */
  engine: "rafiq-quran-asr-tiny" | "rafiq-quran-asr" | "device";
  /** keep a recording of each recitation to listen to afterwards */
  record: boolean;
};
export type State = {
  v: 1;
  settings: Settings;
  lastRead: { ayah: number; page: number; at: number } | null;
  bookmarks: { ayah: number; at: number }[];
  sessions: Session[];
  hifz: Record<number, HifzRec>;
  /** how often each word was missed: "ayah:word" -> count */
  weak: Record<string, number>;
};

const KEY = "rafiq:v1";
const DEFAULT: State = {
  v: 1,
  settings: { name: "", font: 2, reciter: "Husary_128kbps", tolerance: 1, stopOnError: false, firstWord: false, sound: true, vibrate: true, dailyGoal: 10, engine: "rafiq-quran-asr-tiny", record: true },
  lastRead: null,
  bookmarks: [],
  sessions: [],
  hifz: {},
  weak: {},
};

function load(): State {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const s = JSON.parse(raw);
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
const DAY = 86400000;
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
    for (const m of sess.mistakes) if (m.st !== "hint") s.weak[`${m.ayah}:${m.i}`] = (s.weak[`${m.ayah}:${m.i}`] || 0) + 1;
  });
}
export function setMemorized(sura: number, on: boolean) {
  setState((s) => {
    const r = s.hifz[sura] || { box: 0, due: startOfDay() + DAY, last: 0, best: 0 };
    r.memorized = on;
    if (on && !r.due) r.due = startOfDay() + DAY;
    s.hifz[sura] = r;
  });
}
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
