// A printed page of the Madinah mushaf (1405H, 15 lines): the King Fahd Complex page fonts (QPC V1) and the
// line layout from public/layout.json (built and checked word by word by scripts/build_layout.py).
// The page is fitted into its box: every line keeps its place, so hidden words leave their gap (recitation).
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Q, ayahNo } from "./quran";
import { RULES, ayahTajweed, pieces } from "./tajweed";

/** a word: [glyphs, ayah, first word, last word] (word indexes in quran.json's ayah); an ayah mark: [glyph, ayah] */
export type LWord = [string, number, number, number] | [string, number];
export type LLine = ["h", number] | ["b"] | LWord[];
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
function loadFont(family: string, url: string) {
  let p = fonts.get(family);
  if (!p) {
    const f = new FontFace(family, `url(${url})`, { display: "block" });
    p = f.load().then((ff) => {
      document.fonts.add(ff);
    });
    p.catch(() => fonts.delete(family));
    fonts.set(family, p);
  }
  return p;
}
/** the King Fahd Complex Unicode Hafs font (same encoding as quran.json): letters can be coloured for tajweed */
export const hafsFont = () => loadFont("qpc-hafs", "./qpc/hafs.woff2");
const ARD = "٠١٢٣٤٥٦٧٨٩";
const tajCache = new Map<number, { text: string; lab: ReturnType<typeof ayahTajweed>; at: number[] }>();
// quran.json writes the open tanween with the Unicode code points; the Hafs font has them at the King Fahd ones
const toHafs = (t: string) => t.replace(/\u08F0/g, "\u0657").replace(/\u08F1/g, "\u065E").replace(/\u08F2/g, "\u0656");
/** words k0..k1 of an ayah, coloured by their tajweed rule */
function TajWords({ a, k0, k1 }: { a: number; k0: number; k1: number }) {
  let c = tajCache.get(a);
  if (!c) {
    const text = Q().ayat[a];
    const at: number[] = [];
    let o = 0;
    for (const w of text.split(" ")) {
      at.push(o);
      o += w.length + 1;
    }
    c = { text, lab: ayahTajweed(a, text), at };
    tajCache.set(a, c);
  }
  const end = k1 + 1 < c.at.length ? c.at[k1 + 1] - 1 : c.text.length;
  const piece = c.text.slice(c.at[k0], end);
  return (
    <>
      {pieces(piece, c.at[k0], c.lab).map((p, j) =>
        p.r ? (
          <span key={j} style={{ color: RULES[p.r].color }}>
            {toHafs(p.t)}
          </span>
        ) : (
          toHafs(p.t)
        ),
      )}
    </>
  );
}
const pageFont = (page: number) => loadFont(`qpc${page}`, `./qpc/p${page}.woff2`);
/** everything a page needs: the layout, its font, the basmala and sura-name fonts */
export function preparePage(page: number) {
  return Promise.all([loadLayout(), pageFont(page), loadFont("qpc-bsml", "./qpc/bsml.ttf"), loadNames()]).then(() => undefined);
}

/** is the page ready to draw (or did it fail, e.g. offline the first time)? */
export function usePageReady(pages: number[]) {
  const key = pages.join(",");
  const [state, setState] = useState<"wait" | "ok" | "fail">(() => (layout && pages.every((p) => fonts.has(`qpc${p}`)) ? "wait" : "wait"));
  useEffect(() => {
    let live = true;
    setState("wait");
    Promise.all(pages.map(preparePage)).then(
      () => live && setState("ok"),
      () => live && setState("fail"),
    );
    // the pages around it, for a quick turn
    const ps = key.split(",").map(Number);
    const t = setTimeout(() => [ps[0] - 1, ps[ps.length - 1] + 1].forEach((p) => p >= 1 && p <= 604 && pageFont(p).catch(() => {})), 400);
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
  /** the same lines in the Unicode Hafs font, with the tajweed colours */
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
  const [nat, setNat] = useState<number[] | null>(null); // natural width of each line, in em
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
    setNat(null);
  }, [page, tajweed]);
  const fam = tajweed ? "qpc-hafs" : `qpc${page}`;
  useLayoutEffect(() => {
    if (nat || !meas.current) return;
    const rows = [...meas.current.children] as HTMLElement[];
    setNat(rows.map((r) => r.getBoundingClientRect().width / 40));
  }, [nat, page]);

  const special = page <= 2; // al-Fatiha and the start of al-Baqara: short centred lines
  const n = 15;
  const text = nat ? Math.max(...nat.filter((_, i) => Array.isArray(L[i][0])), 1) : 1;
  let lineH = dim.h / n;
  // the widest line fills the width, unless the height is the limit
  // the glyphs are measured without the gaps between words, so a page with many words is not drawn smaller
  // the King Fahd fonts give every full line nearly the same width (14.3em ±4%): one size for all pages
  let fs = nat && dim.w ? Math.min((dim.w * 0.975) / Math.max(text, tajweed ? text : 14.3), lineH / 1.45) : 0;
  if (special && fs) {
    // al-Fatiha and the first page of al-Baqara: larger, evenly spaced lines in the middle of the page
    fs = Math.min((dim.w * 0.74) / text, dim.h / (L.length * 2.05));
    lineH = fs * 2.05;
  }
  const width = special ? dim.w : Math.min(dim.w, Math.max(text, tajweed ? text : 14.3) * fs * 1.015);

  const gap = tajweed ? "0.1em" : "0px";
  const mgap = tajweed ? "0.12em" : "0px";
  const renderLine = (line: LLine, i: number, measure: boolean) => {
    if (line[0] === "h")
      return (
        <div key={i} dir="ltr" className="qpc-head" style={measure ? undefined : { height: lineH }}>
          <SuraName sura={line[1] as number} className="qpc-name" />
        </div>
      );
    if (line[0] === "b")
      return (
        <div key={i} dir="ltr" className="qpc-line justify-center" style={measure ? { fontFamily: "qpc-bsml" } : { height: lineH, fontFamily: "qpc-bsml" }}>
          {'#"!'}
        </div>
      );
    const ws = line as LWord[];
    // a line is full unless a sura ends on it (the next line is a sura title) or it ends the Quran
    const full = !special && nat && (tajweed ? L[i + 1]?.[0] !== "h" && !(page === 604 && i === L.length - 1) : nat[i] > text * 0.8);
    return (
      <div
        key={i}
        className={`qpc-line ${ruled && !measure ? "qpc-ruled" : ""}`}
        style={measure ? { gap: mgap } : { height: lineH, justifyContent: full ? "space-between" : "center", gap: full ? gap : tajweed ? "0.3em" : "0.1em" }}
      >
        {ws.map((w, j) => {
          const a = w[1];
          const ac = ayahClass?.(a) ?? "";
          if (w.length === 2) {
            const m = mark?.(a) ?? {};
            return (
              <span key={j} data-a={a} data-mark className={`qpc-w ${ac} ${m.className ?? ""}`} style={m.hidden ? { visibility: "hidden" } : undefined}>
                {tajweed ? [...String(ayahNo(a))].map((d) => ARD[+d]).join("") : w[0]}
              </span>
            );
          }
          const look = (!measure && word?.(a, w[2], w[3])) || {};
          return (
            <span key={j} data-a={a} data-k={w[2]} onClick={look.onClick} className={`qpc-w relative ${ac} ${look.className ?? ""} ${look.cursor ? "qpc-cursor" : ""}`}>
              <span style={look.hidden ? { visibility: "hidden" } : undefined}>{tajweed ? <TajWords a={a} k0={w[2]} k1={w[3]} /> : w[0]}</span>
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
          className="qpc-page mx-auto flex h-full flex-col"
          style={{ fontFamily: fam, fontSize: fs, width, justifyContent: special ? "center" : "flex-start" }}
          dir="rtl"
        >
          {L.map((line, i) => renderLine(line, i, false))}
        </div>
      )}
    </div>
  );
}
