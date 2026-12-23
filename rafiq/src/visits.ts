// The pages the reader was opened on (newest first), for the history list and the quick way back.
// Turning page by page keeps one visit (its page follows the reader); a jump starts a new one.
import { useSyncExternalStore } from "react";

export type Visit = { page: number; at: number };
const KEY = "rafiq:visits";
let list: Visit[] = (() => {
  try {
    return JSON.parse(localStorage.getItem(KEY) || "[]");
  } catch {
    return [];
  }
})();
const subs = new Set<() => void>();
const save = () => {
  localStorage.setItem(KEY, JSON.stringify(list));
  subs.forEach((f) => f());
};
/** the page the reader jumped from (for the "back to page …" button) */
let from: number | null = null;
let last: number | null = null;

export function visitPage(page: number) {
  const now = Date.now();
  const jump = last === null || Math.abs(page - last) > 1;
  if (last !== null && jump && last !== page) from = last;
  last = page;
  if (!jump && list[0] && now - list[0].at < 3 * 3600_000) {
    list = [{ page, at: now }, ...list.slice(1).filter((v) => v.page !== page)];
  } else list = [{ page, at: now }, ...list.filter((v) => v.page !== page)].slice(0, 120);
  save();
}
/** a new reading session (the reader was closed): the next page opened does not count as a jump from the last one */
export function leaveReader() {
  last = null;
}
export const jumpedFrom = () => from;
export function clearVisits() {
  list = [];
  from = null;
  save();
}
export function useVisits() {
  return useSyncExternalStore(
    (f) => (subs.add(f), () => subs.delete(f)),
    () => list,
  );
}
