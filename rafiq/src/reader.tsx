// The mushaf reader: one page that fills the screen (the text size is fitted to the screen, no scrolling),
// swipe to turn pages, tap to show the controls, press and hold an ayah for its options.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Q, ar, ayahNo, hasBasmalaHeader, juzOf, pageOf, pageRange, suraName, suraOf, suraFirstPage } from "./quran";
import { getState, markRead, setSetting, setState, toggleBookmark, useStore } from "./store";
import { Icon, Sheet, back, go, replaceHash, toast } from "./ui";
import { RULES, ayahTajweed, pieces, rulesIn } from "./tajweed";
import { RECITERS, playAyat, stopAudio } from "./audio";
import { MushafPage, usePageReady } from "./mushafpage";

/** the tafsirs and translations (public/tafsir/<id>, public/tr/<id>; built by scripts/build_library.py) */
export const LIBRARY: { id: string; name: string; kind: "t" | "tr"; by: string; dir?: "ltr" }[] = [
  { id: "muyassar", name: "الميسَّر", kind: "t", by: "التفسير الميسَّر — مجمع الملك فهد لطباعة المصحف الشريف" },
  { id: "mukhtasar", name: "المختصر", kind: "t", by: "المختصر في تفسير القرآن الكريم — مركز تفسير للدراسات القرآنية" },
  { id: "saadi", name: "السعدي", kind: "t", by: "تيسير الكريم الرحمن — عبد الرحمن بن ناصر السعدي" },
  { id: "jalalayn", name: "الجلالين", kind: "t", by: "تفسير الجلالين — جلال الدين المحلي وجلال الدين السيوطي" },
  { id: "ibnkathir", name: "ابن كثير", kind: "t", by: "تفسير القرآن العظيم — ابن كثير" },
  { id: "baghawi", name: "البغوي", kind: "t", by: "معالم التنزيل — البغوي" },
  { id: "wasit", name: "الوسيط", kind: "t", by: "التفسير الوسيط — محمد سيد طنطاوي" },
  { id: "qurtubi", name: "القرطبي", kind: "t", by: "الجامع لأحكام القرآن — القرطبي" },
  { id: "tabari", name: "الطبري", kind: "t", by: "جامع البيان — ابن جرير الطبري" },
  { id: "en-saheeh", name: "English (Saheeh)", kind: "tr", by: "Saheeh International", dir: "ltr" },
  { id: "en-rowwad", name: "English (Rowwad)", kind: "tr", by: "Rowwad Translation Center", dir: "ltr" },
  { id: "fr", name: "Français", kind: "tr", by: "Muhammad Hamidullah", dir: "ltr" },
  { id: "tr", name: "Türkçe", kind: "tr", by: "Diyanet İşleri", dir: "ltr" },
  { id: "id", name: "Indonesia", kind: "tr", by: "Kementerian Agama RI", dir: "ltr" },
  { id: "ms", name: "Melayu", kind: "tr", by: "Abdullah Muhammad Basmeih", dir: "ltr" },
  { id: "ur", name: "اردو", kind: "tr", by: "محمد جوناگڑھی" },
  { id: "fa", name: "فارسی", kind: "tr", by: "IslamHouse.com" },
  { id: "bn", name: "বাংলা", kind: "tr", by: "Abu Bakr Zakaria", dir: "ltr" },
  { id: "de", name: "Deutsch", kind: "tr", by: "Bubenheim & Elyas", dir: "ltr" },
  { id: "es", name: "Español", kind: "tr", by: "Muhammad Isa García", dir: "ltr" },
  { id: "ru", name: "Русский", kind: "tr", by: "Эльмир Кулиев", dir: "ltr" },
];
const LIB = new Map<string, Promise<Record<string, string>>>();
/** one sura of a tafsir or translation, kept after the first load */
export function libOf(id: string, sura: number) {
  const e = LIBRARY.find((x) => x.id === id) ?? LIBRARY[0];
  const key = e.id + ":" + sura;
  let p = LIB.get(key);
  if (!p) {
    p = fetch(`./${e.kind === "t" ? "tafsir" : "tr"}/${e.id}/${sura + 1}.json`).then((r) => {
      if (!r.ok) throw new Error(String(r.status));
      return r.json();
    });
    p.catch(() => LIB.delete(key));
    LIB.set(key, p);
  }
  return p;
}
export const tafsirOf = (sura: number) => libOf("muyassar", sura);

const GAP = 18; // between two pages while turning

/** one page of the mushaf in the row of pages: -1 the next page (left), 0 this page, 1 the previous page (right) */
function Pane({ page, pos, tajweed, ayahClass }: { page: number; pos: number; tajweed: boolean; ayahClass: (a: number) => string }) {
  const ok = usePageReady([page], tajweed) === "ok";
  return (
    <div
      className={`qpc-ink absolute inset-0 bg-[var(--page-bg)] ${pos ? "shadow-[0_0_14px_rgba(0,0,0,.18)]" : ""}`}
      style={{ transform: pos ? `translate3d(calc(${pos * 100}% + ${pos * GAP}px),0,0)` : undefined }}
      aria-hidden={pos ? true : undefined}
    >
      {ok && <MushafPage page={page} tajweed={tajweed} ayahClass={ayahClass} />}
    </div>
  );
}

const noNet = () => toast("تعذّر تشغيل التلاوة — تحتاج إلى اتصال بالإنترنت");
const suraEnd = (a: number) => {
  const s = Q().suras[suraOf(a)];
  return s[3] + s[1] - 1;
};

export function ReaderPage({ page, focus }: { page: number; focus?: number }) {
  const [sel, setSel] = useState<number | null>(null);
  const [tafsir, setTafsir] = useState<number | null>(null);
  const [sheet, setSheet] = useState<"" | "goto" | "player">("");
  // with a mouse (computer) the controls stay on; on a phone a tap shows them
  const desk = useMemo(() => matchMedia("(hover: hover) and (pointer: fine)").matches, []);
  const [ui, setUi] = useState(desk);
  const [playing, setPlaying] = useState(-1);
  const st = useStore((s) => s.settings);
  const bookmarks = useStore((s) => s.bookmarks);
  const [a0, a1] = pageRange(page);
  const box = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState(22);
  const [fitted, setFitted] = useState(false);
  const qs = usePageReady([page], st.tajweed);
  const qpc = qs === "ok";

  // remember where the reader is; count the page as read after a while on it
  useEffect(() => {
    const ayah = focus !== undefined && focus >= a0 && focus < a1 ? focus : a0;
    setState((s) => {
      s.lastRead = { ayah, page, at: Date.now() };
    });
    const t = setTimeout(() => markRead(page), 12000);
    return () => clearTimeout(t);
  }, [page, focus, a0, a1]);
  useEffect(() => () => stopAudio(), []);
  useEffect(() => {
    if (!localStorage.getItem("rafiq:hold-tip")) {
      localStorage.setItem("rafiq:hold-tip", "1");
      setTimeout(() => toast("اضغط مطوّلاً على أي آية لخياراتها، والمس الصفحة لإظهار الأدوات"), 600);
    }
  }, []);
  // follow the recitation onto the next page
  useEffect(() => {
    if (playing >= 0 && (playing < a0 || playing >= a1)) go(`#/read/${pageOf(playing)}`);
  }, [playing, a0, a1]);

  const turn = useCallback(
    (d: number) => {
      const p = page + d;
      if (p >= 1 && p <= 604) {
        if (d > 0) markRead(page);
        replaceHash(`#/read/${p}`);
      }
    },
    [page],
  );

  // the pages sit side by side (the next page on the left, as in a printed mushaf); the finger moves them
  const track = useRef<HTMLDivElement>(null);
  const sliding = useRef(false);
  const setX = (x: number, anim = false) => {
    const t = track.current;
    if (!t) return;
    t.style.transition = anim ? "transform 230ms cubic-bezier(.2,.7,.3,1)" : "none";
    t.style.transform = x ? `translate3d(${x}px,0,0)` : "";
  };
  const slide = useCallback(
    (d: number) => {
      const p = page + d;
      const t = track.current;
      if (p < 1 || p > 604 || sliding.current) return setX(0, true);
      if (!t) return turn(d);
      sliding.current = true;
      setX(d * (t.clientWidth + GAP), true);
      setTimeout(() => turn(d), 230);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [page, turn],
  );
  // the new page is in the middle now: put the track back without a movement (before the screen is drawn)
  useLayoutEffect(() => {
    sliding.current = false;
    setX(0);
  }, [page]);

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft") slide(1);
      else if (e.key === "ArrowRight") slide(-1);
      else if (e.key === "Escape") back("#/");
    };
    addEventListener("keydown", k);
    return () => removeEventListener("keydown", k);
  }, [slide]);

  const blocks = useMemo(() => {
    const out: { sura: number; ayat: number[] }[] = [];
    for (let a = a0; a < a1; a++) {
      const s = suraOf(a);
      if (!out.length || out[out.length - 1].sura !== s) out.push({ sura: s, ayat: [] });
      out[out.length - 1].ayat.push(a);
    }
    return out;
  }, [a0, a1]);

  // fit the text to the page: the largest size at which the whole page shows without scrolling
  const fit = useCallback(() => {
    const b = box.current;
    const c = content.current;
    if (!b || !c) return;
    const h = b.clientHeight;
    const w = b.clientWidth;
    let lo = 12;
    let hi = Math.min(44, Math.max(16, w / 11));
    for (let i = 0; i < 12; i++) {
      const m = (lo + hi) / 2;
      c.style.setProperty("--q-size", m + "px");
      if (c.scrollHeight <= h) lo = m;
      else hi = m;
    }
    c.style.setProperty("--q-size", lo + "px");
    c.style.top = Math.max(0, (h - c.scrollHeight) / 2) + "px"; // short pages (al-Fatiha) sit in the middle
    setSize(lo);
    setFitted(true);
  }, []);
  useLayoutEffect(() => {
    if (qs === "fail") fit();
  }, [fit, page, st.tajweed, qs]);
  useEffect(() => {
    const ro = new ResizeObserver(() => box.current?.offsetParent && fit());
    if (box.current) ro.observe(box.current);
    document.fonts?.ready.then(fit);
    return () => ro.disconnect();
  }, [fit]);

  // touch: swipe = turn the page, tap = show/hide the controls, hold an ayah = its options
  const touch = useRef<{ x: number; y: number; t: number; a: number | null; held: boolean; timer: number; drag?: boolean } | null>(null);
  const onDown = (e: React.PointerEvent) => {
    if (sliding.current) return;
    const el = (e.target as HTMLElement).closest("[data-a]");
    const a = el ? +el.getAttribute("data-a")! : null;
    const t = { x: e.clientX, y: e.clientY, t: Date.now(), a, held: false, timer: 0 };
    if (a !== null)
      t.timer = window.setTimeout(() => {
        t.held = true;
        navigator.vibrate?.(15);
        setSel(a);
      }, 450);
    touch.current = t;
  };
  const onMove = (e: React.PointerEvent) => {
    const t = touch.current;
    if (!t) return;
    const dx = e.clientX - t.x;
    const dy = e.clientY - t.y;
    if (Math.hypot(dx, dy) > 12) clearTimeout(t.timer);
    if (!t.held && !t.drag && Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy)) {
      t.drag = true;
      (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    }
    if (t.drag) {
      // no page beyond the first and the last: the page resists
      const edge = (dx > 0 && page >= 604) || (dx < 0 && page <= 1);
      setX(edge ? dx / 4 : dx);
    }
  };
  const onUp = (e: React.PointerEvent) => {
    const t = touch.current;
    touch.current = null;
    if (!t) return;
    clearTimeout(t.timer);
    if (t.held) return;
    const dx = e.clientX - t.x;
    const dy = e.clientY - t.y;
    const w = track.current?.clientWidth || 360;
    const fast = Math.abs(dx) / Math.max(1, Date.now() - t.t) > 0.35; // a quick flick
    if (t.drag) {
      // Arabic book: swipe right = next page
      if (Math.abs(dx) > w * 0.22 || (fast && Math.abs(dx) > 30)) slide(dx > 0 ? 1 : -1);
      else setX(0, true);
    } else if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.4) slide(dx > 0 ? 1 : -1);
    else if (Math.hypot(dx, dy) < 12) setUi((v) => !v);
  };

  const play = (from: number, to: number, opts = st.play) => playAyat(st.reciter, from, to, setPlaying, noNet, opts);
  const stop = () => {
    stopAudio();
    setPlaying(-1);
  };
  const sura = suraOf(a0);
  const juz = juzOf(a0);
  const isBm = (a: number) => bookmarks.some((x) => x.ayah === a);

  return (
    <div className={`reader fixed inset-0 z-30 mx-auto flex max-w-lg flex-col bg-[var(--page-bg)] select-none ${desk && ui ? "pt-[64px] pb-[76px]" : "pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]"}`} data-testid="reader">
      {/* the page's own margins: sura name and juz, like a printed mushaf */}
      <div className="flex items-center justify-between px-4 pt-1.5 text-[13px] text-stone-500">
        <span className="font-quran">سورة {suraName(sura)}</span>
        <span>الجزء {ar(juz)}</span>
      </div>
      <div className="min-h-0 flex-1 px-1 py-1">
        <article
          className="page-plain flex h-full flex-col overflow-hidden px-1 py-1"
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={() => {
            if (touch.current) clearTimeout(touch.current.timer);
            if (touch.current?.drag) setX(0, true);
            touch.current = null;
          }}
          onContextMenu={(e) => e.preventDefault()}
          data-testid="page"
        >
          {qs !== "fail" && (
            <div className="relative min-h-0 flex-1">
              <div ref={track} className="absolute inset-0 will-change-transform">
                {[page, page + 1, page - 1].map(
                  (p, i) =>
                    p >= 1 &&
                    p <= 604 && (
                      <Pane
                        key={p}
                        page={p}
                        pos={[0, -1, 1][i]}
                        tajweed={st.tajweed}
                        ayahClass={(a) => `${sel === a ? "bg-gold-100" : playing === a ? "bg-brand-100" : focus === a ? "bg-gold-50" : ""} ${isBm(a) ? "qpc-bm" : ""}`}
                      />
                    ),
                )}
              </div>
            </div>
          )}
          <div ref={box} className={`relative min-h-0 flex-1 ${qs !== "fail" ? "hidden" : ""}`}>
            <div ref={content} className={`absolute inset-x-0 top-0 ${fitted && qs === "fail" ? "" : "invisible"}`} style={{ fontSize: "var(--q-size)" }}>
              {qs === "fail" && blocks.map((b) => (
                <section key={b.sura}>
                  {b.ayat[0] === Q().suras[b.sura][3] && <PageSuraHead sura={b.sura} />}
                  <p className="quran fit text-stone-900">
                    {b.ayat.map((a) => (
                      <span key={a} data-a={a} className={`rounded-md transition-colors ${sel === a ? "bg-gold-100" : playing === a ? "bg-brand-100" : focus === a ? "bg-gold-50" : ""}`}>
                        {st.tajweed ? <TajweedText a={a} /> : Q().ayat[a]}{" "}
                        <span className={`ayah-mark ${isBm(a) ? "text-brand-600" : ""}`}>{"\u06DD" + ar(ayahNo(a))}</span>{" "}
                      </span>
                    ))}
                  </p>
                </section>
              ))}
            </div>
          </div>
        </article>
      </div>
      <div className="pb-1 text-center text-[13px] text-gold-700" data-testid="page-no" data-size={Math.round(size)}>
        {ar(page)}
      </div>

      {/* controls, shown with a tap */}
      {ui && (
        <>
          <div className="absolute inset-x-0 top-0 z-10 bg-[var(--page-bg)]/95 px-3 pt-[max(env(safe-area-inset-top),10px)] pb-2 shadow-md backdrop-blur" data-testid="reader-top">
            <div className="flex items-center gap-2">
              <button onClick={() => back("#/index")} className="grid size-10 place-items-center rounded-full bg-white text-stone-600 ring-1 ring-stone-200" aria-label="رجوع">
                <Icon name="back" className="size-5" />
              </button>
              <div className="min-w-0 flex-1">
                <div className="truncate font-bold text-brand-900">سورة {suraName(sura)}</div>
                <div className="text-xs text-stone-500">
                  الجزء {ar(juz)} · الصفحة {ar(page)}
                </div>
              </div>
              <button onClick={() => go("#/")} className="grid size-10 place-items-center rounded-full bg-white text-brand-700 ring-1 ring-stone-200" aria-label="الرئيسية" data-testid="reader-home">
                <Icon name="home" className="size-5" />
              </button>
              <button onClick={() => go("#/search")} className="grid size-10 place-items-center rounded-full bg-white text-brand-700 ring-1 ring-stone-200" aria-label="بحث">
                <Icon name="search" className="size-5" />
              </button>
              <button onClick={() => setSheet("goto")} className="grid size-10 place-items-center rounded-full bg-white text-brand-700 ring-1 ring-stone-200" aria-label="انتقال" data-testid="goto">
                <Icon name="list" className="size-5" />
              </button>
              <button
                onClick={() => setSetting("tajweed", !st.tajweed)}
                className={`grid size-10 place-items-center rounded-full text-[11px] font-bold ring-1 ${st.tajweed ? "bg-gold-500 text-white ring-gold-500" : "bg-white text-gold-700 ring-stone-200"}`}
                aria-label="ألوان التجويد"
                data-testid="tajweed-toggle"
              >
                تجويد
              </button>
            </div>
          </div>
          <div className="absolute inset-x-0 bottom-0 z-10 bg-[var(--page-bg)]/95 px-3 pt-2 pb-[max(env(safe-area-inset-bottom),10px)] shadow-[0_-4px_12px_rgba(0,0,0,.08)] backdrop-blur" data-testid="reader-bottom">
            {st.tajweed && (
              <button onClick={() => go("#/tajweed")} className="mb-2 flex w-full flex-wrap justify-center gap-x-3 gap-y-1 text-[11px]" data-testid="tajweed-legend">
                {LEGEND.map((r) => (
                  <span key={r} className="flex items-center gap-1">
                    <span className="size-2.5 rounded-full" style={{ background: RULES[r].color }} />
                    {RULES[r].name.split(" (")[0]}
                  </span>
                ))}
              </button>
            )}
            <div className="flex items-center justify-between gap-2">
              <button onClick={() => turn(1)} disabled={page >= 604} className="grid size-11 place-items-center rounded-full bg-white text-stone-600 ring-1 ring-stone-200 disabled:opacity-30" aria-label="الصفحة التالية">
                <Icon name="back" className="size-5" />
              </button>
              <button onClick={() => setSheet("player")} className="grid size-11 place-items-center rounded-full bg-white text-brand-700 ring-1 ring-stone-200" aria-label="إعدادات الاستماع" data-testid="player-opts">
                <Icon name="repeat" className="size-5" />
              </button>
              <button
                onClick={() => (playing >= 0 ? stop() : play(a0, suraEnd(a0)))}
                className={`grid size-14 place-items-center rounded-full text-white shadow-lg ${playing >= 0 ? "bg-rose-600" : "bg-brand-700"}`}
                aria-label={playing >= 0 ? "إيقاف التلاوة" : "استماع"}
                data-testid="play"
              >
                <Icon name={playing >= 0 ? "stop" : "play"} className="size-6" />
              </button>
              <button onClick={() => go(`#/rp/${page}/voice`)} className="grid size-11 place-items-center rounded-full bg-white text-brand-700 ring-1 ring-stone-200" aria-label="سمِّع هذه الصفحة">
                <Icon name="mic" className="size-5" />
              </button>
              <button onClick={() => turn(-1)} disabled={page <= 1} className="grid size-11 place-items-center rounded-full bg-white text-stone-600 ring-1 ring-stone-200 disabled:opacity-30" aria-label="الصفحة السابقة">
                <Icon name="next" className="size-5" />
              </button>
            </div>
          </div>
        </>
      )}
      {!ui && playing >= 0 && (
        <button onClick={stop} className="absolute bottom-[max(env(safe-area-inset-bottom),12px)] left-4 z-10 grid size-12 place-items-center rounded-full bg-rose-600 text-white shadow-lg" aria-label="إيقاف التلاوة">
          <Icon name="stop" className="size-5" />
        </button>
      )}

      <Sheet open={sel !== null} onClose={() => setSel(null)} title={sel !== null ? `سورة ${suraName(suraOf(sel))} · الآية ${ar(ayahNo(sel))}` : ""}>
        {sel !== null && (
          <div className="grid grid-cols-2 gap-3" data-testid="ayah-sheet">
            <button className="btn-primary col-span-2" onClick={() => (setTafsir(sel), setSel(null))} data-testid="open-tafsir">
              <Icon name="book" className="size-5" />
              التفسير والترجمة
            </button>
            <button className="btn-soft" onClick={() => (play(sel, suraEnd(sel)), setSel(null))}>
              <Icon name="play" className="size-5 text-brand-700" />
              استمع من هنا
            </button>
            <button className="btn-soft" onClick={() => (play(sel, sel, { ...st.play, each: 1, all: 0 }), setSel(null), toast("تتكرر الآية حتى توقفها"))}>
              <Icon name="repeat" className="size-5 text-brand-700" />
              كرِّر الآية
            </button>
            <button
              className="btn-soft"
              onClick={() => {
                toggleBookmark(sel);
                toast(getState().bookmarks.some((b) => b.ayah === sel) ? "أضيفت العلامة" : "أزيلت العلامة");
                setSel(null);
              }}
            >
              <Icon name="bookmark" className="size-5 text-gold-500" />
              {isBm(sel) ? "إزالة العلامة" : "علامة"}
            </button>
            <button className="btn-soft" onClick={() => (shareAyah(sel), setSel(null))}>
              <Icon name="share" className="size-5 text-brand-700" />
              مشاركة
            </button>
            <AyahRules a={sel} />
            <button className="btn-gold col-span-2" onClick={() => go(`#/setup/${suraOf(sel)}/${ayahNo(sel)}`)}>
              <Icon name="mic" className="size-5" />
              سمِّع من هذه الآية
            </button>
          </div>
        )}
      </Sheet>
      <TafsirSheet ayah={tafsir} onChange={setTafsir} />
      <Sheet open={sheet === "goto"} onClose={() => setSheet("")} title="انتقل إلى">
        <GotoForm page={page} onDone={() => setSheet("")} />
      </Sheet>
      <Sheet open={sheet === "player"} onClose={() => setSheet("")} title="الاستماع والتكرار">
        <PlayerOptions
          onPlay={(from, to) => {
            setSheet("");
            play(from, to, getState().settings.play);
          }}
          page={page}
        />
      </Sheet>
    </div>
  );
}

function PageSuraHead({ sura }: { sura: number }) {
  return (
    <div className="my-[.3em]">
      <div className="sura-head px-[1.4em] py-[.15em] text-center text-white">
        <div className="quran !text-center !leading-[1.7]" style={{ fontSize: ".85em" }}>
          سورة {suraName(sura)}
        </div>
      </div>
      {hasBasmalaHeader(sura) && <div className="quran fit !text-center text-brand-900">{Q().ayat[0]}</div>}
    </div>
  );
}

export async function shareAyah(a: number) {
  const txt = `﴿${Q().ayat[a]}﴾ [${suraName(suraOf(a))}: ${ar(ayahNo(a))}]`;
  try {
    if (navigator.share) await navigator.share({ text: txt });
    else {
      await navigator.clipboard.writeText(txt);
      toast("نُسخت الآية");
    }
  } catch {
    /* cancelled */
  }
}

export function TafsirSheet({ ayah, onChange }: { ayah: number | null; onChange: (a: number | null) => void }) {
  const [id, setId] = useState(() => localStorage.getItem("rafiq:tafsir") || "muyassar");
  const [res, setRes] = useState<{ txt: string; from: number } | null>(null);
  const [err, setErr] = useState(false);
  const e = LIBRARY.find((x) => x.id === id) ?? LIBRARY[0];
  useEffect(() => {
    if (ayah === null) return;
    setRes(null);
    setErr(false);
    let live = true;
    libOf(id, suraOf(ayah)).then(
      (d) => {
        if (!live) return;
        const no = ayahNo(ayah);
        let t = d[String(no)] ?? "";
        let from = no;
        if (t.startsWith("=")) {
          from = +t.slice(1); // explained together with the ayat before it
          t = d[String(from)] ?? "";
        }
        if (!t) {
          // no entry of its own: the explanation of the passage that contains it
          for (let k = no - 1; k >= 1 && !t; k--) if (d[String(k)] && !d[String(k)].startsWith("=")) (t = d[String(k)]), (from = k);
        }
        setRes({ txt: t, from });
      },
      () => live && setErr(true),
    );
    return () => {
      live = false;
    };
  }, [ayah, id]);
  const pick = (x: string) => {
    localStorage.setItem("rafiq:tafsir", x);
    setId(x);
  };
  return (
    <Sheet open={ayah !== null} onClose={() => onChange(null)} title={ayah !== null ? `${e.kind === "t" ? "تفسير" : "ترجمة"} ${e.name} · ${suraName(suraOf(ayah))} ${ar(ayahNo(ayah))}` : ""}>
      {ayah !== null && (
        <div data-testid="tafsir">
          <div className="no-scrollbar -mx-1 mb-3 flex gap-1.5 overflow-x-auto px-1 pb-1" data-testid="lib-chips">
            {LIBRARY.map((x, i) => (
              <button
                key={x.id}
                onClick={() => pick(x.id)}
                className={`chip shrink-0 ${x.id === id ? "bg-brand-700 text-white ring-brand-700" : x.kind === "tr" ? "bg-sky-50 text-sky-800 ring-sky-100" : ""} ${i > 0 && LIBRARY[i - 1].kind !== x.kind ? "ms-2" : ""}`}
                data-testid={`lib-${x.id}`}
              >
                {x.name}
              </button>
            ))}
          </div>
          <div className="quran mb-3 rounded-2xl bg-gold-50 p-3 !text-[21px] !leading-loose text-stone-800">{Q().ayat[ayah]}</div>
          {err ? (
            <p className="text-sm text-rose-600">تعذّر التحميل — يحتاج إلى اتصال بالإنترنت أول مرة لكل سورة.</p>
          ) : res === null ? (
            <p className="text-sm text-stone-500">جارٍ التحميل…</p>
          ) : (
            <>
              {res.from !== ayahNo(ayah) && <p className="mb-2 text-xs font-bold text-gold-700">تفسير الآيات {ar(res.from)}–{ar(ayahNo(ayah))} معاً:</p>}
              <p dir={e.dir ?? "rtl"} className={`max-h-[45vh] overflow-y-auto whitespace-pre-line text-[15px] leading-8 text-stone-700 ${e.dir ? "text-left" : ""}`} data-testid="tafsir-text">
                {res.txt || "لا يوجد نص لهذه الآية."}
              </p>
            </>
          )}
          <p className="mt-3 text-[11px] text-stone-400">المصدر: {e.by}.</p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button className="btn-soft" disabled={ayah >= Q().ayat.length - 1} onClick={() => onChange(ayah + 1)}>
              <Icon name="back" className="size-5" />
              الآية التالية
            </button>
            <button className="btn-soft" disabled={ayah <= 0} onClick={() => onChange(ayah - 1)}>
              السابقة
              <Icon name="next" className="size-5" />
            </button>
          </div>
        </div>
      )}
    </Sheet>
  );
}

function GotoForm({ page, onDone }: { page: number; onDone: () => void }) {
  const [p, setP] = useState(String(page));
  const to = (h: string) => {
    onDone();
    setTimeout(() => go(h), 0);
  };
  return (
    <div className="space-y-4" data-testid="goto-form">
      <div>
        <div className="mb-1 text-sm font-bold text-stone-600">رقم الصفحة (١–٦٠٤)</div>
        <div className="flex gap-2">
          <input type="number" inputMode="numeric" min={1} max={604} value={p} onChange={(e) => setP(e.target.value)} className="min-w-0 flex-1 rounded-2xl bg-stone-50 px-4 py-3 text-center text-lg ring-1 ring-stone-200 outline-none focus:ring-brand-500" data-testid="goto-page" />
          <button className="btn-primary" disabled={!(+p >= 1 && +p <= 604)} onClick={() => to(`#/read/${Math.round(+p)}`)}>
            اذهب
          </button>
        </div>
      </div>
      <label className="block">
        <div className="mb-1 text-sm font-bold text-stone-600">السورة</div>
        <select className="w-full rounded-2xl bg-stone-50 px-4 py-3 ring-1 ring-stone-200" value="" onChange={(e) => to(`#/read/${suraFirstPage(+e.target.value)}`)}>
          <option value="">اختر سورة…</option>
          {Q().suras.map((s, i) => (
            <option key={i} value={i}>
              {ar(i + 1)}. {s[0]}
            </option>
          ))}
        </select>
      </label>
      <div>
        <div className="mb-1 text-sm font-bold text-stone-600">الجزء</div>
        <div className="grid grid-cols-6 gap-1.5">
          {Q().juz.map((a, j) => (
            <button key={j} onClick={() => to(`#/read/${pageOf(a)}`)} className={`rounded-xl py-2 text-sm font-bold ring-1 ${juzOf(pageRange(page)[0]) === j + 1 ? "bg-brand-700 text-white ring-brand-700" : "bg-white ring-stone-200"}`}>
              {ar(j + 1)}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

const EACH = [1, 2, 3, 5, 7, 10];
const ALL = [1, 2, 3, 5, 10, 0];
const RATES = [0.75, 1, 1.25, 1.5];
/** listening options for memorizing: reciter, repeat each ayah, repeat the range, speed */
export function PlayerOptions({ onPlay, page, range }: { onPlay: (from: number, to: number) => void; page?: number; range?: [number, number] }) {
  const st = useStore((s) => s.settings);
  const pl = st.play;
  const setPl = (p: Partial<typeof pl>) => setSetting("play", { ...pl, ...p });
  const [scope, setScope] = useState<"page" | "sura" | "range">(range ? "range" : "page");
  const pr = page ? pageRange(page) : null;
  const span: [number, number] | null = scope === "range" && range ? range : scope === "page" && pr ? [pr[0], pr[1] - 1] : pr ? [pr[0], suraEnd(pr[0])] : range ?? null;
  const Row = ({ label, children }: { label: string; children: React.ReactNode }) => (
    <div>
      <div className="mb-1.5 text-sm font-bold text-stone-600">{label}</div>
      <div className="flex flex-wrap gap-1.5">{children}</div>
    </div>
  );
  const chip = (on: boolean) => `chip ${on ? "bg-brand-700 text-white ring-brand-700" : "bg-white ring-stone-200"}`;
  return (
    <div className="space-y-4" data-testid="player-sheet">
      <label className="block">
        <div className="mb-1.5 text-sm font-bold text-stone-600">القارئ</div>
        <select value={st.reciter} onChange={(e) => setSetting("reciter", e.target.value)} className="w-full rounded-2xl bg-stone-50 px-4 py-3 ring-1 ring-stone-200">
          {RECITERS.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </select>
      </label>
      {(page || range) && (
        <Row label="ماذا تسمع؟">
          {range && (
            <button className={chip(scope === "range")} onClick={() => setScope("range")}>
              المقطع
            </button>
          )}
          {page && (
            <>
              <button className={chip(scope === "page")} onClick={() => setScope("page")}>
                هذه الصفحة
              </button>
              <button className={chip(scope === "sura")} onClick={() => setScope("sura")}>
                إلى آخر السورة
              </button>
            </>
          )}
        </Row>
      )}
      <Row label="تكرار كل آية">
        {EACH.map((n) => (
          <button key={n} className={chip(pl.each === n)} onClick={() => setPl({ each: n })} data-testid={`each-${n}`}>
            {n === 1 ? "مرة" : `${ar(n)} مرات`}
          </button>
        ))}
      </Row>
      <Row label="تكرار المقطع كاملاً">
        {ALL.map((n) => (
          <button key={n} className={chip(pl.all === n)} onClick={() => setPl({ all: n })}>
            {n === 0 ? "بلا توقف" : n === 1 ? "مرة" : `${ar(n)} مرات`}
          </button>
        ))}
      </Row>
      <Row label="السرعة">
        {RATES.map((r) => (
          <button key={r} className={chip(pl.rate === r)} onClick={() => setPl({ rate: r })}>
            {ar(r)}×
          </button>
        ))}
      </Row>
      {span && (
        <button className="btn-primary w-full" onClick={() => onPlay(span[0], span[1])} data-testid="player-start">
          <Icon name="play" className="size-5" />
          ابدأ الاستماع
        </button>
      )}
      <p className="text-center text-[11px] text-stone-400">التلاوات من everyayah.com وتحتاج إلى الإنترنت.</p>
    </div>
  );
}

// ---------------- tajweed ----------------
const LEGEND = ["madd_lazim", "madd_muttasil", "madd_munfasil", "madd_arid", "ghunnah", "ikhfa", "idgham_g", "iqlab", "qalqalah", "silent"] as const;

export function TajweedText({ a }: { a: number }) {
  const t = Q().ayat[a];
  const lab = ayahTajweed(a, t);
  return (
    <>
      {pieces(t, 0, lab).map((p, j) =>
        p.r ? (
          <span key={j} style={{ color: RULES[p.r].color }}>
            {p.t}
          </span>
        ) : (
          p.t
        ),
      )}
    </>
  );
}

function AyahRules({ a }: { a: number }) {
  const list = rulesIn(Q().ayat[a]);
  if (!list.length) return null;
  return (
    <div className="col-span-2 rounded-2xl bg-stone-50 p-3" data-testid="ayah-rules">
      <div className="mb-2 text-sm font-bold text-brand-900">أحكام التجويد في هذه الآية</div>
      <div className="max-h-40 space-y-1.5 overflow-y-auto">
        {list.map((x, i) => (
          <div key={i} className="flex items-center gap-2 text-sm">
            <span className="size-3 shrink-0 rounded-full" style={{ background: RULES[x.rule].color }} />
            <span className="font-bold" style={{ color: RULES[x.rule].color }}>
              {RULES[x.rule].name}
            </span>
            <span className="quran ms-auto !text-[19px] !leading-normal">{x.word}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
