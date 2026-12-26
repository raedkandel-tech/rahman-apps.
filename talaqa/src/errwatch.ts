// Error watch: an error on a user's phone is sent (short, no data) to the academy's server,
// where the manager sees it in «أخطاء التطبيقات» (supabase/015_app_errors.sql).
// The same file is in every app (academy, rafiq, talaqa, hisabati, matjari).
import type { SupabaseClient } from "@supabase/supabase-js";

type App = "academy" | "rafiq" | "talaqa" | "hisabati" | "matjari";
type Item = { m: string; s?: string; p?: string };
const QUEUE = "rahman:errq";
let cfg: { app: App; client: () => SupabaseClient } | null = null;
const seen = new Set<string>();
let sent = 0;

/** noise that is not ours: browser extensions, lost connections, the browser's own quirks */
const noise = (m: string, s = "") =>
  /ResizeObserver loop|^Script error\.?$|chrome-extension:|moz-extension:|safari-extension:|AbortError|The user aborted|NotAllowedError|play\(\) request was interrupted/i.test(m + " " + s) ||
  (/fetch|network|load failed|timeout|offline/i.test(m) && !navigator.onLine);

const page = () => {
  const h = /token|code=|error_description/i.test(location.hash) ? "" : location.hash;
  return (location.pathname + h).slice(0, 300);
};
const read = (): Item[] => { try { return JSON.parse(localStorage.getItem(QUEUE) || "[]"); } catch { return []; } };
const write = (q: Item[]) => { try { localStorage.setItem(QUEUE, JSON.stringify(q.slice(-20))); } catch { /* full */ } };

async function flush() {
  if (!cfg || !navigator.onLine) return;
  const q = read();
  if (!q.length) return;
  write([]);
  for (const it of q) {
    try {
      const { error } = await cfg.client().rpc("log_app_error", {
        p_app: cfg.app, p_message: it.m, p_stack: it.s ?? null, p_page: it.p ?? null, p_ua: navigator.userAgent.slice(0, 300), p_version: null,
      });
      // the server has no 015 yet: nothing to do
      if (error && !/log_app_error|schema cache|does not exist/i.test(error.message)) write([...read(), it]);
    } catch { write([...read(), it]); return; }
  }
}

/** sends one error (also for errors the app catches and shows itself) */
export function reportError(e: unknown, where?: string) {
  if (typeof window === "undefined") return;
  const err = e as { message?: string; stack?: string; reason?: unknown } | undefined;
  const m = String(err?.message ?? e ?? "").slice(0, 500);
  const s = err?.stack ? String(err.stack).slice(0, 3000) : undefined;
  if (!m || noise(m, s)) return;
  const key = m + "|" + (where ?? "");
  if (seen.has(key) || sent >= 15) return;
  seen.add(key); sent++;
  write([...read(), { m: where ? `[${where}] ${m}` : m, s, p: page() }]);
  void flush();
}

/** once, when the app opens */
export function watchErrors(app: App, client: () => SupabaseClient) {
  if (typeof window === "undefined" || cfg) return;
  cfg = { app, client };
  addEventListener("error", (e) => {
    const t = e.target as HTMLElement | null;
    // a picture or script that did not load (most often: no internet)
    if (t && t !== (window as unknown) && t.tagName) return;
    reportError(e.error ?? e.message);
  });
  addEventListener("unhandledrejection", (e) => reportError(e.reason));
  addEventListener("online", () => void flush());
  setTimeout(() => void flush(), 5000);
}
