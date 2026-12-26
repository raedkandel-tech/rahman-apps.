// Keeping recitations, tafsirs and translations on the phone, to use them with no internet.
import { useSyncExternalStore } from "react";
import { downloadSura, isDownloaded, removeSura } from "./audio";
import { LIBRARY } from "./reader";

const LIBCACHE = "rafiq-models-v1"; // the store the service worker reads tafsir/ and tr/ from (kept across updates)
const LIBKEY = "rafiq:lib-dl";

/** what is downloading now (one job at a time), for the progress bars */
type Job = { key: string; done: number; total: number } | null;
let job: Job = null;
let stopFlag = false;
const subs = new Set<() => void>();
const set = (j: Job) => {
  job = j;
  subs.forEach((f) => f());
};
export const bump = () => subs.forEach((f) => f());
export const useJob = () =>
  useSyncExternalStore(
    (cb) => {
      subs.add(cb);
      return () => subs.delete(cb);
    },
    () => job,
  );
export const stopJob = () => {
  stopFlag = true;
};

// ---- recitations ----
export const suraCount = (reciter: string) => {
  let n = 0;
  for (let s = 0; s < 114; s++) if (isDownloaded(reciter, s)) n++;
  return n;
};
/** download suras of a reciter one after another (all of them, or the ones given) */
export async function downloadReciter(reciter: string, suras: number[] = Array.from({ length: 114 }, (_, i) => i)) {
  if (job) return;
  const todo = suras.filter((s) => !isDownloaded(reciter, s));
  stopFlag = false;
  set({ key: "r:" + reciter, done: 0, total: todo.length });
  try {
    for (let i = 0; i < todo.length && !stopFlag; i++) {
      await downloadSura(reciter, todo[i], () => {});
      set({ key: "r:" + reciter, done: i + 1, total: todo.length });
    }
  } finally {
    set(null);
  }
}
export async function deleteReciter(reciter: string) {
  for (let s = 0; s < 114; s++) if (isDownloaded(reciter, s)) await removeSura(reciter, s);
  bump();
}

// ---- tafsirs and translations ----
const libList = (): string[] => {
  try {
    return JSON.parse(localStorage.getItem(LIBKEY) || "[]");
  } catch {
    return [];
  }
};
export const libDownloaded = (id: string) => libList().includes(id);
const libUrl = (id: string, sura: number) => {
  const e = LIBRARY.find((x) => x.id === id)!;
  const u = new URL(`./${e.kind === "t" ? "tafsir" : "tr"}/${e.id}/${sura + 1}.json`, location.href);
  return u.origin + u.pathname;
};
/** a stored file of a tafsir or translation (used when the service worker is not running) */
export async function libStored(id: string, sura: number) {
  try {
    return (await (await caches.open(LIBCACHE)).match(libUrl(id, sura))) ?? null;
  } catch {
    return null;
  }
}
export async function downloadLib(id: string) {
  if (job) return;
  stopFlag = false;
  set({ key: "l:" + id, done: 0, total: 114 });
  try {
    const c = await caches.open(LIBCACHE);
    let next = 0,
      done = 0;
    const work = async () => {
      while (next < 114 && !stopFlag) {
        const u = libUrl(id, next++);
        if (!(await c.match(u))) {
          const r = await fetch(u, { cache: "no-store" });
          if (!r.ok) throw new Error(String(r.status));
          await c.put(u, r);
        }
        set({ key: "l:" + id, done: ++done, total: 114 });
      }
    };
    await Promise.all([work(), work(), work(), work()]);
    if (!stopFlag) localStorage.setItem(LIBKEY, JSON.stringify([...libList().filter((x) => x !== id), id]));
  } finally {
    set(null);
  }
}
export async function deleteLib(id: string) {
  try {
    const c = await caches.open(LIBCACHE);
    for (let s = 0; s < 114; s++) await c.delete(libUrl(id, s));
  } catch {
    /* ignore */
  }
  localStorage.setItem(LIBKEY, JSON.stringify(libList().filter((x) => x !== id)));
  bump();
}
/** size on the phone, in MB */
export const LIB_MB: Record<string, number> = {
  muyassar: 2.3, mukhtasar: 2.2, saadi: 5.6, jalalayn: 2.9, ibnkathir: 24, baghawi: 15, wasit: 17, qurtubi: 32, tabari: 36,
  "en-saheeh": 1.2, "en-rowwad": 1.1, fr: 1.2, tr: 1.3, id: 1.4, ms: 1.7, ur: 1.7, fa: 1.8, bn: 2.4, de: 1.3, es: 1.2, ru: 1.7,
};
/** a whole recitation, roughly (about 21 hours of murattal recitation), in MB */
export const reciterMB = (id: string) => {
  const kbps = +(/(\d+)kbps/.exec(id)?.[1] ?? 128);
  return Math.round(((kbps * 1000) / 8) * 21 * 3600 / 1e6 / 10) * 10;
};
