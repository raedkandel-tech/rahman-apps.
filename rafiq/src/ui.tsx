import { useEffect, useRef, useState, type ReactNode } from "react";
import { ar } from "./quran";
import { EN, L, LOCALE } from "./i18n";
import { getState } from "./store";

/** recite a page straight away, with the choices kept in the settings */
export const recitePageHref = (page: number) => {
  const s = getState().settings;
  return `#/rp/${page}/${s.reciteMode ?? "voice"}/${s.reciteShow ?? "hide"}`;
};
/** recite a whole sura straight away */
export const reciteSuraHref = (sura: number, from: number, to: number) => {
  const s = getState().settings;
  return `#/recite/${sura}/${from}/${to}/${s.reciteMode ?? "voice"}/${s.reciteShow ?? "hide"}`;
};

export const go = (h: string) => {
  location.hash = h;
};
// the screens visited inside the app (history.length also counts other sites, so it can't tell)
const trail: string[] = [location.hash || "#/"];
addEventListener("hashchange", () => {
  const h = location.hash || "#/";
  if (trail.length > 1 && trail[trail.length - 2] === h) trail.pop();
  else if (trail[trail.length - 1] !== h) trail.push(h);
});
/** page turns replace the current screen */
export const replaceHash = (h: string) => {
  history.replaceState(null, "", h);
  trail[trail.length - 1] = h;
  dispatchEvent(new HashChangeEvent("hashchange"));
};
export const back = (fallback = "#/") => {
  if (trail.length > 1) history.back();
  else {
    history.replaceState(null, "", fallback);
    trail[0] = fallback;
    dispatchEvent(new HashChangeEvent("hashchange"));
  }
};

export function Icon({ name, className = "size-6" }: { name: string; className?: string }) {
  const p: Record<string, ReactNode> = {
    home: <path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />,
    download: <path d="M12 4v11m-4.5-4.5L12 15l4.5-4.5M5 19.5h14" />,
    book: (
      <>
        <path d="M12 6.5C10 5 7 4.5 3.5 5v13c3.5-.5 6.5 0 8.5 1.5 2-1.5 5-2 8.5-1.5V5C17 4.5 14 5 12 6.5z" />
        <path d="M12 6.5v13" />
      </>
    ),
    mic: (
      <>
        <rect x="9" y="3" width="6" height="11" rx="3" />
        <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
      </>
    ),
    star: <path d="m12 3 2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.4 6.7 19.4l1.2-6L3.4 9.3l6-.7z" />,
    gear: (
      <>
        <circle cx="12" cy="12" r="3" />
        <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
      </>
    ),
    search: (
      <>
        <circle cx="11" cy="11" r="7" />
        <path d="m20 20-3.5-3.5" />
      </>
    ),
    // back/next follow the reading direction; chev-r/chev-l are fixed
    back: EN ? <path d="m15 18-6-6 6-6" /> : <path d="m9 18 6-6-6-6" />,
    next: EN ? <path d="m9 18 6-6-6-6" /> : <path d="m15 18-6-6 6-6" />,
    "chev-r": <path d="m9 18 6-6-6-6" />,
    "chev-l": <path d="m15 18-6-6 6-6" />,
    trash: <path d="M4 7h16M9 7V4h6v3m-8 0 1 13h8l1-13M10 11v6m4-6v6" />,
    copy: (
      <>
        <rect x="8" y="8" width="12" height="12" rx="2" />
        <path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3" />
      </>
    ),
    close: <path d="M6 6l12 12M18 6 6 18" />,
    globe: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M3 12h18M12 3c2.5 2.7 3.8 5.7 3.8 9s-1.3 6.3-3.8 9c-2.5-2.7-3.8-5.7-3.8-9S9.5 5.7 12 3z" />
      </>
    ),
    undo: <path d="M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />,
    bookmark: <path d="M6 3h12v18l-6-4-6 4z" />,
    play: <path d="M7 4v16l13-8z" />,
    stop: <rect x="6" y="6" width="12" height="12" rx="2" />,
    eye: (
      <>
        <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
        <circle cx="12" cy="12" r="3" />
      </>
    ),
    bulb: <path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.3 1 2.1h5c0-.8.4-1.6 1-2.1A6 6 0 0 0 12 3z" />,
    check: <path d="m5 12 5 5L20 7" />,
    repeat: <path d="M17 2l4 4-4 4M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4M21 13v2a3 3 0 0 1-3 3H3" />,
    clock: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3 2" />
      </>
    ),
    list: <path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" />,
    flame: <path d="M12 22c4 0 7-2.7 7-7 0-4-3-6-4-10-2 2-2.5 4-2.5 5.5C11 9 10 7.5 10 6c-3 2.5-5 5.5-5 9 0 4.3 3 7 7 7z" />,
    share: <path d="M12 3v13M7 8l5-5 5 5M5 14v6h14v-6" />,
    headphones: <path d="M3 18v-6a9 9 0 0 1 18 0v6M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z" />,
    target: (
      <>
        <circle cx="12" cy="12" r="9" />
        <circle cx="12" cy="12" r="5" />
        <circle cx="12" cy="12" r="1" />
      </>
    ),
    chart: <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />,
    calendar: (
      <>
        <rect x="3" y="5" width="18" height="16" rx="2" />
        <path d="M16 3v4M8 3v4M3 10h18" />
      </>
    ),
    users: <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8" />,
    sparkle: <path d="M12 3v4M12 17v4M3 12h4M17 12h4M5.6 5.6l2.8 2.8M15.6 15.6l2.8 2.8M18.4 5.6l-2.8 2.8M8.4 15.6l-2.8 2.8" />,
  };
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      {p[name]}
    </svg>
  );
}

/** sura number inside an eight-point star */
export function NumStar({ n, className = "size-11", tone = "gold" }: { n: number; className?: string; tone?: "gold" | "green" | "white" }) {
  const bg = tone === "gold" ? "bg-gold-500" : tone === "green" ? "bg-brand-700" : "bg-white/20";
  return (
    <span className={`relative grid shrink-0 place-items-center ${className}`}>
      <span className={`star8 absolute inset-0 ${bg}`} />
      <span className="star8 absolute inset-[3px] bg-white/95" />
      <span className="relative text-[13px] font-bold text-brand-800">{ar(n)}</span>
    </span>
  );
}

export function TopBar({ title, sub, onBack, right }: { title: ReactNode; sub?: ReactNode; onBack?: () => void; right?: ReactNode }) {
  return (
    <header className="sticky top-0 z-20 bg-[var(--page-bg)]/90 px-4 pt-[max(env(safe-area-inset-top),12px)] pb-2 backdrop-blur">
      <div className="flex items-center gap-2">
        {onBack && (
          <button onClick={onBack} className="grid size-10 place-items-center rounded-full bg-white text-stone-600 ring-1 ring-stone-200" aria-label={L("رجوع", "Back")}>
            <Icon name="back" className="size-5" />
          </button>
        )}
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-lg font-bold text-brand-900">{title}</h1>
          {sub && <p className="truncate text-xs text-stone-500">{sub}</p>}
        </div>
        {right}
      </div>
    </header>
  );
}

export function Sheet({ open, onClose, children, title, head }: { open: boolean; onClose: () => void; children: ReactNode; title?: ReactNode; head?: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const h = () => onClose();
    addEventListener("hashchange", h);
    return () => removeEventListener("hashchange", h);
  }, [open, onClose]);
  // pull the sheet down by its handle (or its title) to close it
  const panel = useRef<HTMLDivElement>(null);
  const drag = useRef<{ y: number; t: number; dy: number } | null>(null);
  const move = (dy: number, anim: boolean) => {
    const el = panel.current;
    if (!el) return;
    el.style.transition = anim ? "transform 200ms cubic-bezier(.2,.7,.3,1)" : "none";
    el.style.transform = dy > 0 ? `translate3d(0,${dy}px,0)` : "";
  };
  const grab = {
    onPointerDown: (e: React.PointerEvent) => {
      drag.current = { y: e.clientY, t: Date.now(), dy: 0 };
      (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    },
    onPointerMove: (e: React.PointerEvent) => {
      const d = drag.current;
      if (!d) return;
      d.dy = Math.max(0, e.clientY - d.y);
      move(d.dy, false);
    },
    onPointerUp: () => {
      const d = drag.current;
      drag.current = null;
      if (!d) return;
      const h = panel.current?.offsetHeight || 400;
      const fast = d.dy / Math.max(1, Date.now() - d.t) > 0.5;
      if (d.dy > Math.min(140, h * 0.3) || (fast && d.dy > 30)) {
        move(h, true);
        setTimeout(onClose, 180);
      } else move(0, true);
    },
    onPointerCancel: () => {
      drag.current = null;
      move(0, true);
    },
  };
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40" onClick={onClose}>
      <div
        ref={panel}
        className="max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white px-5 pb-[max(env(safe-area-inset-bottom),20px)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
        data-testid="sheet"
      >
        <div className="sticky top-0 z-10 -mx-5 bg-white px-5">
          <div className="cursor-grab touch-none pt-3 pb-1" {...grab} data-testid="sheet-grab">
            <div className="mx-auto mb-3 h-1.5 w-12 rounded-full bg-stone-300" />
            {title && <h3 className="mb-2 text-center text-lg font-bold text-brand-900">{title}</h3>}
          </div>
          {head}
        </div>
        {children}
      </div>
    </div>
  );
}

let toastSet: ((t: string | null) => void) | null = null;
export function toast(t: string) {
  toastSet?.(t);
}
export function ToastHost() {
  const [t, setT] = useState<string | null>(null);
  useEffect(() => {
    toastSet = setT;
    return () => {
      toastSet = null;
    };
  }, []);
  useEffect(() => {
    if (!t) return;
    const id = setTimeout(() => setT(null), 2200);
    return () => clearTimeout(id);
  }, [t]);
  if (!t) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-28 z-[60] flex justify-center px-6">
      <div className="rounded-2xl bg-stone-900/90 px-4 py-2.5 text-sm font-medium text-white shadow-lg">{t}</div>
    </div>
  );
}

export function Toggle({ on, onChange, label, sub }: { on: boolean; onChange: (v: boolean) => void; label: string; sub?: string }) {
  return (
    <button onClick={() => onChange(!on)} className="flex w-full items-center gap-3 py-3 text-start">
      <div className="min-w-0 flex-1">
        <div className="font-medium">{label}</div>
        {sub && <div className="text-xs text-stone-500">{sub}</div>}
      </div>
      <span className={`relative h-7 w-12 shrink-0 rounded-full transition ${on ? "bg-brand-600" : "bg-stone-300"}`}>
        <span className={`absolute top-1 size-5 rounded-full bg-white shadow transition-all ${on ? "right-6" : "right-1"}`} />
      </span>
    </button>
  );
}

export function Ring({ pct, size = 64, stroke = 7, children }: { pct: number; size?: number; stroke?: number; children?: ReactNode }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <span className="relative inline-grid place-items-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} stroke="currentColor" strokeOpacity=".15" strokeWidth={stroke} fill="none" />
        <circle cx={size / 2} cy={size / 2} r={r} stroke="currentColor" strokeWidth={stroke} fill="none" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - Math.max(0, Math.min(1, pct)))} />
      </svg>
      <span className="absolute inset-0 grid place-items-center">{children}</span>
    </span>
  );
}

export const fmtDate = (t: number) => new Date(t).toLocaleDateString("ar-SY-u-nu-latn", { day: "numeric", month: "long" });
export const fmtMins = (secs: number) => (secs < 60 ? `${ar(secs)} ${L("ث", "s")}` : `${ar(Math.round(secs / 60))} ${L("د", "min")}`);

/** the tabs; inside the mushaf they sit under its own controls (inline) */
export function Nav({ tab, inline }: { tab: string; inline?: boolean }) {
  const items = [
    ["read", "#/", "book", L("المصحف", "Mushaf")],
    ["index", "#/index", "list", L("الفهرس", "Index")],
    ["setup", "", "mic", L("تسميع", "Recite")],
    ["hifz", "#/hifz", "star", L("حفظي", "My hifz")],
    ["settings", "#/settings", "gear", L("الإعدادات", "Settings")],
  ];
  return (
    <nav className={inline ? "border-t border-stone-200/70 pt-1" : "fixed inset-x-0 bottom-0 z-40 mx-auto max-w-lg border-t border-stone-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur"} data-testid="tabs">
      <div className="grid grid-cols-5">
        {items.map(([k, h, ic, l]) =>
          k === "setup" ? (
            <button key={k} onClick={() => go(recitePageHref(getState().lastRead?.page ?? 1))} className="relative flex flex-col items-center pb-2" aria-label={l} data-testid={`tab-${k}`}>
              <span className={`-mt-5 grid size-14 place-items-center rounded-full text-white shadow-lg ring-4 ring-white ${tab === k ? "bg-gold-500" : "bg-brand-700"}`}>
                <Icon name={ic} className="size-7" />
              </span>
              <span className={`text-[11px] font-bold ${tab === k ? "text-gold-700" : "text-stone-500"}`}>{l}</span>
            </button>
          ) : (
            <button key={k} onClick={() => go(h)} data-testid={`tab-${k}`} className={`flex flex-col items-center gap-0.5 py-2 text-[11px] font-bold ${tab === k ? "text-brand-700" : "text-stone-400"}`}>
              <Icon name={ic} className="size-6" />
              {l}
            </button>
          ),
        )}
      </div>
    </nav>
  );
}
