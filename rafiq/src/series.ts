// "Test me" as a series of questions (like a sheikh testing a student): random starting points
// from a pool of ayat; at the end a summary of all answers.
import { ayahNo, suraLen, suraOf } from "./quran";
import type { Session } from "./store";
import { EN, L, LOCALE } from "./i18n";

type Series = { n: number; ids: string[]; pool: number[]; count: number; used: number[]; label: string };
const KEY = "rafiq:series";

const read = (): Series | null => {
  try {
    return JSON.parse(sessionStorage.getItem(KEY) || "null");
  } catch {
    return null;
  }
};
const write = (s: Series | null) => (s ? sessionStorage.setItem(KEY, JSON.stringify(s)) : sessionStorage.removeItem(KEY));

/** route of a random question from the pool (avoiding ayat used already when possible) */
function question(s: Series): string | null {
  const free = s.pool.filter((a) => !s.used.some((u) => Math.abs(u - a) < s.count + 1));
  const from = free.length ? free : s.pool;
  if (!from.length) return null;
  const a = from[Math.floor(Math.random() * from.length)];
  s.used.push(a);
  const sura = suraOf(a);
  const f = ayahNo(a);
  const t = Math.min(suraLen(sura), f + s.count - 1);
  return `#/recite/${sura}/${f}/${t}/voice/test`;
}

/** start a series; returns the route of the first question */
export function startSeries(pool: number[], n: number, count: number, label: string): string | null {
  const s: Series = { n, ids: [], pool, count, used: [], label };
  const r = question(s);
  write(n > 1 ? s : null);
  return r;
}
/** text for the top bar while a series runs, e.g. "السؤال ٢ من ٥" */
export function seriesActive(): string {
  const s = read();
  if (!s) return "";
  const ar = (x: number) => String(x).replace(/\d/g, (d) => "0123456789"[+d]);
  return L(`السؤال ${ar(s.ids.length + 1)} من ${ar(s.n)} · ${s.label}`, `Question ${s.ids.length + 1} of ${s.n} · ${s.label}`);
}
/** after a question: the next one, or the summary */
export function nextInSeries(sess: Session): string {
  const s = read();
  if (!s) return `#/result/${sess.id}`;
  s.ids.push(sess.id);
  if (s.ids.length >= s.n) {
    write(null);
    sessionStorage.setItem(KEY + ":last", JSON.stringify(s.ids));
    return `#/testsum`;
  }
  const r = question(s);
  write(s);
  return r ?? `#/testsum`;
}
export const lastSeries = (): string[] => {
  try {
    return JSON.parse(sessionStorage.getItem(KEY + ":last") || "[]");
  } catch {
    return [];
  }
};
export const stopSeries = () => write(null);
