import { useEffect, useMemo, useRef, useState } from "react";
import { Q, ar, ayahNo, hasBasmalaHeader, juzOf, pageOf, pageRange, search, suraName, suraOf, suraFirstPage, ayahIndex } from "./quran";
import { getState, setState, toggleBookmark, useStore } from "./store";
import { Icon, NumStar, Sheet, TopBar, back, go, toast } from "./ui";
import { normWord } from "./match";
import { playAyat, stopAudio } from "./audio";

// ---------------- index (suras / juz / bookmarks) ----------------
export function IndexPage() {
  const [tab, setTab] = useState<"s" | "j" | "b">("s");
  const [q, setQ] = useState("");
  const bookmarks = useStore((s) => s.bookmarks);
  const hifz = useStore((s) => s.hifz);
  const qn = normWord(q);
  const suras = Q().suras.map((s, i) => ({ s, i })).filter(({ s, i }) => !qn || normWord(s[0]).includes(qn) || String(i + 1) === q.trim());
  return (
    <div className="pb-28">
      <TopBar
        title="فهرس المصحف"
        sub="برواية حفص عن عاصم"
        right={
          <button onClick={() => go("#/search")} className="grid size-10 place-items-center rounded-full bg-white text-brand-700 ring-1 ring-stone-200" aria-label="بحث">
            <Icon name="search" className="size-5" />
          </button>
        }
      />
      <div className="px-4">
        <div className="mb-3 grid grid-cols-3 rounded-2xl bg-white p-1 ring-1 ring-stone-200">
          {(
            [
              ["s", "السور"],
              ["j", "الأجزاء"],
              ["b", "العلامات"],
            ] as const
          ).map(([k, l]) => (
            <button key={k} onClick={() => setTab(k)} className={`rounded-xl py-2 text-sm font-bold ${tab === k ? "bg-brand-700 text-white" : "text-stone-600"}`}>
              {l}
            </button>
          ))}
        </div>
        {tab === "s" && (
          <>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ابحث باسم السورة أو رقمها" className="mb-3 w-full rounded-2xl bg-white px-4 py-3 ring-1 ring-stone-200 outline-none focus:ring-brand-500" />
            <div className="card divide-y divide-stone-100 overflow-hidden">
              {suras.map(({ s, i }) => (
                <div key={i} className="flex items-center gap-3 px-3 py-2.5">
                  <button onClick={() => go(`#/read/${suraFirstPage(i)}/${s[3]}`)} className="flex min-w-0 flex-1 items-center gap-3 text-start">
                    <NumStar n={i + 1} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 font-bold text-stone-800">
                        سورة {s[0]}
                        {hifz[i]?.memorized && <span className="rounded-full bg-brand-50 px-2 text-[11px] text-brand-700">محفوظة</span>}
                      </div>
                      <div className="text-xs text-stone-500">
                        {s[2] === "m" ? "مكية" : "مدنية"} · {ar(s[1])} آية · ص {ar(suraFirstPage(i))}
                      </div>
                    </div>
                  </button>
                  <button onClick={() => go(`#/setup/${i}`)} className="grid size-10 place-items-center rounded-full bg-brand-50 text-brand-700" aria-label={`تسميع سورة ${s[0]}`}>
                    <Icon name="mic" className="size-5" />
                  </button>
                </div>
              ))}
            </div>
          </>
        )}
        {tab === "j" && (
          <div className="grid grid-cols-2 gap-3">
            {Q().juz.map((a, j) => (
              <button key={j} onClick={() => go(`#/read/${pageOf(a)}/${a}`)} className="card p-3 text-start active:scale-[.98]">
                <div className="flex items-center gap-2">
                  <NumStar n={j + 1} className="size-9" tone="green" />
                  <div className="font-bold text-brand-900">الجزء {ar(j + 1)}</div>
                </div>
                <div className="mt-2 truncate text-xs text-stone-500">
                  {suraName(suraOf(a))} · آية {ar(ayahNo(a))} · ص {ar(pageOf(a))}
                </div>
                <div className="quran mt-1 truncate !text-[18px] !leading-loose text-stone-600 !text-start">{Q().ayat[a].split(" ").slice(0, 4).join(" ")}</div>
              </button>
            ))}
          </div>
        )}
        {tab === "b" &&
          (bookmarks.length ? (
            <div className="space-y-3">
              {bookmarks.map((b) => (
                <button key={b.ayah} onClick={() => go(`#/read/${pageOf(b.ayah)}/${b.ayah}`)} className="card block w-full p-4 text-start">
                  <div className="mb-1 flex items-center gap-2 text-sm font-bold text-brand-800">
                    <Icon name="bookmark" className="size-4 text-gold-500" />
                    سورة {suraName(suraOf(b.ayah))} · آية {ar(ayahNo(b.ayah))}
                  </div>
                  <div className="quran line-clamp-2 !text-[20px] !text-start text-stone-700">{Q().ayat[b.ayah]}</div>
                </button>
              ))}
            </div>
          ) : (
            <Empty icon="bookmark" text="لا توجد علامات بعد. اضغط على أي آية في المصحف ثم «علامة»." />
          ))}
      </div>
    </div>
  );
}

export function Empty({ icon, text }: { icon: string; text: string }) {
  return (
    <div className="card grid place-items-center gap-2 p-8 text-center text-stone-500">
      <Icon name={icon} className="size-10 text-stone-300" />
      <p className="text-sm">{text}</p>
    </div>
  );
}

// ---------------- the mushaf page ----------------
export function SuraHeader({ sura }: { sura: number }) {
  return (
    <div className="my-3">
      <div className="sura-head px-8 py-2.5 text-center text-white">
        <div className="text-[11px] text-gold-100/90">
          {Q().suras[sura][2] === "m" ? "مكية" : "مدنية"} · آياتها {ar(Q().suras[sura][1])}
        </div>
        <div className="quran !text-[24px] !leading-snug !text-center">سورة {suraName(sura)}</div>
      </div>
      {hasBasmalaHeader(sura) && <div className="quran mt-2 !text-center !leading-normal text-brand-900">{Q().ayat[0]}</div>}
    </div>
  );
}

export function ReaderPage({ page, focus }: { page: number; focus?: number }) {
  const [sel, setSel] = useState<number | null>(null);
  const [playing, setPlaying] = useState(-1);
  const reciter = useStore((s) => s.settings.reciter);
  const bookmarks = useStore((s) => s.bookmarks);
  const [a0, a1] = pageRange(page);
  const touch = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const ayah = focus !== undefined && focus >= a0 && focus < a1 ? focus : a0;
    setState((s) => {
      s.lastRead = { ayah, page, at: Date.now() };
    });
    if (focus !== undefined) {
      requestAnimationFrame(() => document.getElementById(`a${focus}`)?.scrollIntoView({ block: "center" }));
    } else scrollTo(0, 0);
  }, [page, focus, a0, a1]);
  useEffect(() => () => stopAudio(), []);
  // follow the recitation onto the next page
  useEffect(() => {
    if (playing >= 0 && (playing < a0 || playing >= a1)) go(`#/read/${pageOf(playing)}/${playing}`);
    if (playing >= 0) document.getElementById(`a${playing}`)?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [playing, a0, a1]);

  const turn = (d: number) => {
    const p = page + d;
    if (p >= 1 && p <= 604) go(`#/read/${p}`);
  };

  const blocks = useMemo(() => {
    const out: { sura: number; ayat: number[] }[] = [];
    for (let a = a0; a < a1; a++) {
      const s = suraOf(a);
      if (!out.length || out[out.length - 1].sura !== s) out.push({ sura: s, ayat: [] });
      out[out.length - 1].ayat.push(a);
    }
    return out;
  }, [a0, a1]);

  const sura = suraOf(a0);
  return (
    <div
      className="pb-32"
      onTouchStart={(e) => (touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY })}
      onTouchEnd={(e) => {
        const t = touch.current;
        if (!t) return;
        const dx = e.changedTouches[0].clientX - t.x;
        const dy = e.changedTouches[0].clientY - t.y;
        if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.5) turn(dx > 0 ? 1 : -1); // Arabic book: swipe right = next page
      }}
    >
      <TopBar
        title={`سورة ${suraName(sura)}`}
        sub={`الجزء ${ar(juzOf(a0))} · الصفحة ${ar(page)}`}
        onBack={() => back("#/index")}
        right={
          <button
            onClick={() => {
              if (playing >= 0) {
                stopAudio();
                setPlaying(-1);
              } else playAyat(reciter, sel ?? a0, Q().suras[suraOf(sel ?? a0)][3] + Q().suras[suraOf(sel ?? a0)][1] - 1, setPlaying, () => toast("تعذّر تشغيل التلاوة — تحتاج إلى اتصال بالإنترنت"));
            }}
            className={`grid size-10 place-items-center rounded-full ring-1 ${playing >= 0 ? "bg-brand-700 text-white ring-brand-700" : "bg-white text-brand-700 ring-stone-200"}`}
            aria-label={playing >= 0 ? "إيقاف التلاوة" : "استماع"}
          >
            <Icon name={playing >= 0 ? "stop" : "play"} className="size-5" />
          </button>
        }
      />
      <div className="px-3">
        <article className="mushaf px-4 py-3" data-testid="page">
          {blocks.map((b) => (
            <section key={b.sura}>
              {b.ayat[0] === Q().suras[b.sura][3] && <SuraHeader sura={b.sura} />}
              <p className="quran text-stone-900">
                {b.ayat.map((a) => {
                  const isBm = bookmarks.some((x) => x.ayah === a);
                  return (
                    <span
                      key={a}
                      id={`a${a}`}
                      onClick={() => setSel(a)}
                      className={`rounded-lg transition-colors ${sel === a ? "bg-gold-100" : playing === a ? "bg-brand-100" : focus === a ? "bg-gold-50" : ""}`}
                    >
                      {Q().ayat[a]}{" "}
                      <span className={`ayah-mark ${isBm ? "text-brand-600" : ""}`}>
                        {"\u06DD" + ar(ayahNo(a))}
                      </span>{" "}
                    </span>
                  );
                })}
              </p>
            </section>
          ))}
          <div className="mt-2 text-center text-sm text-gold-700">{ar(page)}</div>
        </article>
        <div className="mt-4 flex items-center justify-between gap-3">
          <button onClick={() => turn(1)} disabled={page >= 604} className="btn-soft flex-1">
            <Icon name="back" className="size-5" />
            الصفحة التالية
          </button>
          <button onClick={() => turn(-1)} disabled={page <= 1} className="btn-soft flex-1">
            السابقة
            <Icon name="next" className="size-5" />
          </button>
        </div>
      </div>
      <Sheet open={sel !== null} onClose={() => setSel(null)} title={sel !== null ? `سورة ${suraName(suraOf(sel))} · الآية ${ar(ayahNo(sel))}` : ""}>
        {sel !== null && (
          <div className="grid grid-cols-2 gap-3">
            <button
              className="btn-soft"
              onClick={() => {
                toggleBookmark(sel);
                toast(getState().bookmarks.some((b) => b.ayah === sel) ? "أضيفت العلامة" : "أزيلت العلامة");
                setSel(null);
              }}
            >
              <Icon name="bookmark" className="size-5 text-gold-500" />
              {bookmarks.some((b) => b.ayah === sel) ? "إزالة العلامة" : "علامة"}
            </button>
            <button
              className="btn-soft"
              onClick={() => {
                const s = suraOf(sel);
                playAyat(reciter, sel, Q().suras[s][3] + Q().suras[s][1] - 1, setPlaying, () => toast("تعذّر تشغيل التلاوة — تحتاج إلى اتصال بالإنترنت"));
                setSel(null);
              }}
            >
              <Icon name="play" className="size-5 text-brand-700" />
              استمع من هنا
            </button>
            <button className="btn-primary col-span-2" onClick={() => go(`#/setup/${suraOf(sel)}/${ayahNo(sel)}`)}>
              <Icon name="mic" className="size-5" />
              سمِّع من هذه الآية
            </button>
            <button
              className="btn-soft col-span-2"
              onClick={() => {
                const txt = `${Q().ayat[sel]} [${suraName(suraOf(sel))}: ${ayahNo(sel)}]`;
                navigator.clipboard?.writeText(txt).then(
                  () => toast("نُسخت الآية"),
                  () => toast("تعذّر النسخ"),
                );
                setSel(null);
              }}
            >
              نسخ نص الآية
            </button>
          </div>
        )}
      </Sheet>
    </div>
  );
}

// ---------------- search ----------------
export function SearchPage() {
  const [q, setQ] = useState("");
  const res = useMemo(() => (normWord(q).length >= 2 ? search(q, normWord, 150) : []), [q]);
  return (
    <div className="pb-28">
      <TopBar title="البحث في القرآن" onBack={() => back("#/index")} />
      <div className="px-4">
        <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="اكتب كلمة أو أكثر (بدون تشكيل)" className="mb-2 w-full rounded-2xl bg-white px-4 py-3 ring-1 ring-stone-200 outline-none focus:ring-brand-500" />
        {q && <p className="mb-3 text-xs text-stone-500">{res.length >= 150 ? "أكثر من ١٥٠ نتيجة — أضف كلمة أخرى" : `${ar(res.length)} نتيجة`}</p>}
        <div className="space-y-3">
          {res.map((a) => (
            <button key={a} onClick={() => go(`#/read/${pageOf(a)}/${a}`)} className="card block w-full p-4 text-start">
              <div className="mb-1 text-sm font-bold text-brand-800">
                سورة {suraName(suraOf(a))} · آية {ar(ayahNo(a))}
              </div>
              <div className="quran !text-[20px] !text-start text-stone-700">{Q().ayat[a]}</div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

export const firstAyahOfSura = (s: number) => ayahIndex(s, 1);
