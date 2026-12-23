import { useEffect, useMemo, useRef, useState } from "react";
import { Q, ar, ayahNo, hasBasmalaHeader, juzOf, pageOf, pageRange, search, suraName, suraOf, suraFirstPage, ayahIndex } from "./quran";
import { getState, setSetting, setState, toggleBookmark, useStore } from "./store";
import { Icon, NumStar, Sheet, Toggle, TopBar, back, go, toast } from "./ui";
import { RULES, ayahTajweed, pieces, rulesIn, type Rule } from "./tajweed";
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

export { ReaderPage } from "./reader";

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

// ---------------- tajweed ----------------
export function TajweedPage() {
  const tj = useStore((s) => s.settings.tajweed);
  const groups = [...new Set(Object.values(RULES).map((r) => r.group))];
  return (
    <div className="pb-28">
      <TopBar title="أحكام التجويد" sub="رواية حفص عن عاصم من طريق الشاطبية" onBack={() => back("#/index")} />
      <div className="space-y-4 px-4">
        <div className="card p-4">
          <Toggle on={tj} onChange={(v) => setSetting("tajweed", v)} label="تلوين أحكام التجويد في المصحف" sub="في صفحات المصحف وفي التسميع" />
        </div>
        <p className="px-1 text-xs leading-6 text-stone-500">
          الألوان مأخوذة من علامات الضبط في مصحف المدينة نفسه (مجمع الملك فهد)، وقد طوبقت آلياً مع بيانات تجويد مستقلة منشورة. هي عون على القراءة الصحيحة، والمرجع في الأداء هو التلقي من شيخ متقن.
        </p>
        {groups.map((g) => (
          <section key={g}>
            <h2 className="mb-2 font-bold text-brand-900">{g}</h2>
            <div className="space-y-2">
              {(Object.keys(RULES) as Rule[])
                .filter((r) => RULES[r].group === g)
                .map((r) => (
                  <div key={r} className="card flex gap-3 p-4">
                    <span className="mt-1 size-4 shrink-0 rounded-full" style={{ background: RULES[r].color }} />
                    <div>
                      <div className="font-bold" style={{ color: RULES[r].color }}>
                        {RULES[r].name}
                      </div>
                      <div className="mt-1 text-sm leading-7 text-stone-600">{RULES[r].how}</div>
                    </div>
                  </div>
                ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
