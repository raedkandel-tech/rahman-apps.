// Spaced review per mushaf page (604 pages). Pure functions, testable without a browser.
// Each page has its own interval and "ease", in the spirit of SM-2:
//  - a clean recitation (90%+) makes the gap grow (1 → 3 → ivl × ease days),
//  - a fair one (75–89%) keeps it about the same,
//  - a weak one (<75%) brings the page back tomorrow and lowers its ease.

export const DAY = 86400000;
export type PageRec = {
  mem: boolean; // the student says this page is memorized
  ease: number; // 1.3 .. 3.0
  ivl: number; // days until the next review
  due: number; // start of the due day (ms)
  last: number; // last recitation time (0 = never)
  reps: number; // clean recitations in a row
  lapses: number; // times the page fell back to daily
  score: number; // last score 0..100 (-1 = never)
};

export const startOfDay = (t = Date.now()) => {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};
export const newPage = (due: number): PageRec => ({ mem: true, ease: 2.5, ivl: 0, due, last: 0, reps: 0, lapses: 0, score: -1 });

/** Update one page after a recitation that scored pct (0..100). */
export function review(r: PageRec, pct: number, at: number): PageRec {
  const n = { ...r, last: at, score: Math.round(pct) };
  if (pct >= 90) {
    n.reps = r.reps + 1;
    n.ivl = n.reps === 1 ? 1 : n.reps === 2 ? 3 : Math.round(Math.max(r.ivl, 1) * r.ease);
    if (pct >= 97) n.ease = Math.min(3, r.ease + 0.05);
  } else if (pct >= 75) {
    n.ivl = Math.max(1, Math.round(Math.max(r.ivl, 1) * 1.2));
    n.ease = Math.max(1.3, r.ease - 0.05);
  } else {
    n.reps = 0;
    n.lapses = r.lapses + 1;
    n.ivl = 1;
    n.ease = Math.max(1.3, r.ease - 0.2);
  }
  n.ivl = Math.min(n.ivl, 120);
  n.due = startOfDay(at) + n.ivl * DAY;
  return n;
}

/**
 * New pages are spread over the coming days so no day gets more than `perDay` reviews.
 * Returns the due day for each new page (in order).
 */
export function spread(existingDue: number[], count: number, perDay: number, today = startOfDay()): number[] {
  const load = new Map<number, number>();
  for (const d of existingDue) if (d > today) load.set(d, (load.get(d) || 0) + 1);
  const out: number[] = [];
  let day = today + DAY;
  for (let k = 0; k < count; k++) {
    while ((load.get(day) || 0) >= Math.max(1, perDay)) day += DAY;
    load.set(day, (load.get(day) || 0) + 1);
    out.push(day);
  }
  return out;
}

/** Pages due today (or overdue): most overdue first, then the weakest. */
export function duePages(pages: Record<number, PageRec>, now = Date.now()): number[] {
  const end = startOfDay(now) + DAY - 1;
  return Object.entries(pages)
    .filter(([, r]) => r.mem && r.due <= end)
    .sort(([, a], [, b]) => a.due - b.due || a.score - b.score)
    .map(([p]) => +p);
}

/**
 * Score per page from one recitation: words recited on that page and their mistakes.
 * err/skip count as a full mistake, a hint as half.
 */
export function pageScores(words: { page: number; st: "ok" | "err" | "skip" | "hint" }[]): Map<number, { n: number; pct: number }> {
  const acc = new Map<number, { n: number; bad: number }>();
  for (const w of words) {
    const a = acc.get(w.page) || { n: 0, bad: 0 };
    a.n++;
    a.bad += w.st === "ok" ? 0 : w.st === "hint" ? 0.5 : 1;
    acc.set(w.page, a);
  }
  const out = new Map<number, { n: number; pct: number }>();
  acc.forEach((a, p) => out.set(p, { n: a.n, pct: a.n ? ((a.n - a.bad) / a.n) * 100 : 0 }));
  return out;
}

/** Text for "in N days". */
export const daysWord = (d: number) => (d === 1 ? "يوم" : d === 2 ? "يومين" : d <= 10 ? "أيام" : "يوماً");
