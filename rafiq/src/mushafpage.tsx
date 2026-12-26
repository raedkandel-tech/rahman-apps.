import { rubAt } from "./hizb";
// A printed page of the Madinah mushaf (1405H, 15 lines): the King Fahd Complex page fonts (QPC V1) and the
// line layout from public/layout.json (built and checked word by word by scripts/build_layout.py).
// The page is fitted into its box: every line keeps its place, so hidden words leave their gap (recitation).
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";

/** a word: [glyphs, ayah, first word, last word] (word indexes in quran.json's ayah); an ayah mark: [glyph, ayah] */
export type LWord = [string, number, number, number] | [string, number];
export type LLine = ["h", number] | ["b", string] | LWord[];
type Layout = { pages: LLine[][] };

let layout: Layout | null = null;
let layoutP: Promise<Layout> | null = null;
export function loadLayout() {
  if (layout) return Promise.resolve(layout);
  if (!layoutP)
    layoutP = fetch("./layout.json")
      .then((r) => {
        if (!r.ok) throw new Error(String(r.status));
        return r.json();
      })
      .then((d: Layout) => (layout = d))
      .catch((e) => {
        layoutP = null;
        throw e;
      });
  return layoutP;
}
export const pageLines = (page: number) => layout?.pages[page - 1];

/** the calligraphic sura names, as drawings (the same in every browser) */
let names: [string, string][] | null = null;
let namesP: Promise<void> | null = null;
function loadNames() {
  if (names) return Promise.resolve();
  if (!namesP)
    namesP = fetch("./qpc/sura-names.json")
      .then((r) => {
        if (!r.ok) throw new Error(String(r.status));
        return r.json();
      })
      .then((d) => {
        names = d;
      })
      .catch((e) => {
        namesP = null;
        throw e;
      });
  return namesP;
}
export function SuraName({ sura, className = "" }: { sura: number; className?: string }) {
  const n = names?.[sura];
  if (!n) return null;
  return (
    <svg viewBox={n[0]} className={className} fill="currentColor" role="img" aria-label="">
      <path transform="scale(1,-1)" d={n[1]} />
    </svg>
  );
}

const fonts = new Map<string, Promise<void>>();
const loaded = new Set<string>(); // fonts already in the document
const natCache = new Map<number, number[]>(); // measured line widths (em) per page
function loadFont(family: string, url: string) {
  let p = fonts.get(family);
  if (!p) {
    const f = new FontFace(family, `url(${url})`, { display: "block" });
    p = f.load().then((ff) => {
      document.fonts.add(ff);
      loaded.add(family);
    });
    p.catch(() => fonts.delete(family));
    fonts.set(family, p);
  }
  return p;
}
// a page font: QPC V4 (King Fahd Complex). Its colour palettes: 0 tajweed, 1 tajweed on dark,
// 3 plain black, 4 plain white. Named palettes are declared once per page font.
const palettes = new Set<number>();
export function pageFont(page: number, _taj = false) {
  return loadFont(`qpc${page}`, `./qpc/p${page}.woff2`).then(() => {
    if (palettes.has(page)) return;
    palettes.add(page);
    const st = document.createElement("style");
    // one-colour palettes for the states of a word in a recitation (CSS colour does not reach colour fonts)
    const one = (c: string) => `base-palette:3;override-colors:${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15].map((i) => `${i} ${c}`).join(",")}`;
    const tones: [string, string, string][] = [
      ["w-err", "#dc2626", "#f87171"],
      ["w-skip", "#c2410c", "#fb923c"],
      ["w-hint", "#2563eb", "#60a5fa"],
      ["qpc-bm", "#047857", "#34d399"],
      ["qpc-grey", "#a8a29e", "#78716c"],
    ];
    st.textContent = [0, 1, 3, 4].map((n) => `@font-palette-values --q${n}p${page}{font-family:qpc${page};base-palette:${n}}`).join("") +
      tones.map(([k, l, d]) => `@font-palette-values --${k}${page}{font-family:qpc${page};${one(l)}}@font-palette-values --${k}d${page}{font-family:qpc${page};${one(d)}}` +
        `.qpc-p${page} .${k}{font-palette:--${k}${page}}html.dark .qpc-p${page} .${k}{font-palette:--${k}d${page}}`).join("") +
      `.qpc-p${page}{font-palette:--q3p${page}}html.dark .qpc-p${page}{font-palette:--q4p${page}}` +
      `.qpc-p${page}.qpc-taj{font-palette:--q0p${page}}html.dark .qpc-p${page}.qpc-taj{font-palette:--q1p${page}}`;
    document.head.appendChild(st);
  });
}
/** everything a page needs: the layout, its font, the basmala and sura-name fonts */
export function preparePage(page: number, taj = false) {
  return Promise.all([loadLayout(), pageFont(page, taj), loadFont("qpc-bsml", "./qpc/bsml.ttf"), loadNames()]).then(() => undefined);
}

/** is the page ready to draw (or did it fail, e.g. offline the first time)? */
export function usePageReady(pages: number[], taj = false) {
  const key = pages.join(",") + (taj ? "t" : "");
  const isReady = () => !!layout && !!names && loaded.has("qpc-bsml") && pages.every((p) => loaded.has(`qpc${p}`) && palettes.has(p));
  const [state, setState] = useState<"wait" | "ok" | "fail">(() => (isReady() ? "ok" : "wait"));
  useEffect(() => {
    let live = true;
    // a page already loaded is drawn at once (no blank moment on a page turn)
    setState(isReady() ? "ok" : "wait");
    Promise.all(pages.map((p) => preparePage(p, taj))).then(
      () => live && setState("ok"),
      () => live && setState("fail"),
    );
    // the pages around it, for a quick turn
    const ps = pages;
    const t = setTimeout(() => [ps[0] - 1, ps[ps.length - 1] + 1, ps[0] - 2, ps[ps.length - 1] + 2].forEach((p) => p >= 1 && p <= 604 && pageFont(p, taj).catch(() => {})), 150);
    return () => {
      live = false;
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return state;
}

export type WordLook = { className?: string; hidden?: boolean; overlay?: ReactNode; onClick?: () => void; cursor?: boolean };

export function MushafPage({
  page,
  word,
  mark,
  ayahClass,
  lines: ruled,
  tajweed = false,
  className = "",
}: {
  /** the King Fahd tajweed font (QPC V4): the colours are part of the glyphs */
  tajweed?: boolean;
  page: number;
  /** how to show a word (recitation): hidden words keep their place */
  word?: (a: number, k0: number, k1: number) => WordLook;
  mark?: (a: number) => { className?: string; hidden?: boolean };
  ayahClass?: (a: number) => string;
  /** draw the faint ruling under every line (recitation) */
  lines?: boolean;
  className?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [dim, setDim] = useState({ w: 0, h: 0 });
  const [nat, setNat] = useState<number[] | null>(() => natCache.get(page) ?? null); // natural width of each line, in em
  const L = pageLines(page)!;

  useLayoutEffect(() => {
    const b = box.current;
    if (!b) return;
    const ro = new ResizeObserver(() => setDim({ w: b.clientWidth, h: b.clientHeight }));
    ro.observe(b);
    setDim({ w: b.clientWidth, h: b.clientHeight });
    return () => ro.disconnect();
  }, []);

  // measure the lines once per page (the glyphs scale with the font size, so em widths do not change)
  const meas = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    setNat(natCache.get(page) ?? null);
  }, [page]);
  const fam = `qpc${page}`;
  useLayoutEffect(() => {
    if (nat || !meas.current) return;
    const rows = [...meas.current.children] as HTMLElement[];
    const v = rows.map((r) => r.getBoundingClientRect().width / 40);
    natCache.set(page, v);
    setNat(v);
  }, [nat, page]);

  const special = page <= 2; // al-Fatiha and the start of al-Baqara: short centred lines
  const n = 15;
  const text = nat ? Math.max(...nat.filter((_, i) => Array.isArray(L[i][0])), 1) : 1;
  let lineH = dim.h / n;
  // the widest line fills the width, unless the height is the limit
  // the glyphs are measured without the gaps between words, so a page with many words is not drawn smaller
  // in this print every full line has the same width: the widest line fills the page
  let fs = nat && dim.w ? Math.min((dim.w * 0.985) / text, lineH / 1.4) : 0;
  if (special && fs) {
    // al-Fatiha and the first page of al-Baqara: larger, evenly spaced lines in the middle of the page
    fs = Math.min((dim.w * 0.74) / text, dim.h / (L.length * 2.05));
    lineH = fs * 2.05;
  }
  const width = special ? dim.w : Math.min(dim.w, text * fs * 1.01);

  const gap = "0px";
  const mgap = "0px";
  const renderLine = (line: LLine, i: number, measure: boolean) => {
    if (line[0] === "h")
      return (
        <div key={i} dir="ltr" className="qpc-head" style={measure ? undefined : { height: lineH }}>
          <SuraName sura={line[1] as number} className="qpc-name" />
        </div>
      );
    if (line[0] === "b")
      return (
        <div key={i} className="qpc-line justify-center" style={measure ? { fontFamily: "qpc-bsml" } : { height: lineH, fontFamily: "qpc-bsml" }}>
          {(line as ["b", string])[1]}
        </div>
      );
    const ws = line as LWord[];
    // a line is full unless a sura ends on it (the next line is a sura title) or it ends the Quran
    // every line is full, except where a sura ends (the next line is a sura title) and the end of the Quran
    const full = !special && nat && L[i + 1]?.[0] !== "h" && !(page === 604 && i === L.length - 1) && nat[i] > text * 0.6;
    return (
      <div
        key={i}
        className={`qpc-line ${ruled && !measure ? "qpc-ruled" : ""}`}
        style={measure ? { gap: mgap } : { height: lineH, justifyContent: full ? "space-between" : "center", gap: full ? gap : "0.04em" }}
      >
        {ws.map((w, j) => {
          const a = w[1];
          const ac = ayahClass?.(a) ?? "";
          if (w.length === 2) {
            const m = mark?.(a) ?? {};
            return (
              <span key={j} data-a={a} data-mark className={`qpc-w ${ac} ${m.className ?? ""}`} style={m.hidden ? { visibility: "hidden" } : undefined}>
                {w[0]}
              </span>
            );
          }
          const look = (!measure && word?.(a, w[2], w[3])) || {};
          return (
            <span key={j} data-a={a} data-k={w[2]} onClick={look.onClick} className={`qpc-w relative ${ac} ${look.className ?? ""} ${look.cursor ? "qpc-cursor" : ""}`}>
              {w[2] === 0 && a > 0 && rubAt(a) >= 0 && <span className="qpc-rub">{"\u06DE"}</span>}
              <span style={look.hidden ? { visibility: "hidden" } : undefined}>{w[0]}</span>
              {look.overlay && <span className="absolute inset-0 grid place-items-center font-sans text-[.45em] text-stone-400">{look.overlay}</span>}
            </span>
          );
        })}
      </div>
    );
  };

  return (
    <div ref={box} className={`relative h-full w-full ${className}`} data-testid="qpc-page" data-fs={Math.round(fs)}>
      {!nat && (
        <div ref={meas} className="pointer-events-none invisible absolute top-0 right-0 flex flex-col items-start" style={{ fontFamily: fam, fontSize: 40 }} aria-hidden>
          {L.map((line, i) => (
            <div key={i} style={{ width: "max-content" }}>
              {renderLine(line, i, true)}
            </div>
          ))}
        </div>
      )}
      {nat && fs > 0 && (
        <div
          className={`qpc-page qpc-p${page} ${tajweed ? "qpc-taj" : ""} mx-auto flex h-full flex-col`}
          style={{ fontFamily: fam, fontSize: fs, width, justifyContent: special ? "center" : "flex-start" }}
          dir="rtl"
        >
          {L.map((line, i) => renderLine(line, i, false))}
        </div>
      )}
    </div>
  );
}
