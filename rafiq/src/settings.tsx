import { useRef, useState } from "react";
import { Q, ar } from "./quran";
import { exportBackup, importBackup, resetAll, setSetting, useStore } from "./store";
import { RECITERS } from "./audio";
import { Toggle, TopBar, toast } from "./ui";
import { canListen } from "./listen";
import { MODELS, canRunModel, deleteModel, loadModel, modelDownloaded, useModelState } from "./asr/engine";

export const FONT_SIZES = [22, 25, 28, 32, 36];

export function SettingsPage() {
  const s = useStore((x) => x.settings);
  const file = useRef<HTMLInputElement>(null);
  return (
    <div className="pb-28">
      <TopBar title="الإعدادات" />
      <div className="space-y-4 px-4">
        <div className="card space-y-3 p-4">
          <label className="block">
            <span className="mb-1 block text-sm font-bold text-stone-600">اسمك (للترحيب)</span>
            <input value={s.name} onChange={(e) => setSetting("name", e.target.value)} className="w-full rounded-2xl bg-stone-50 px-4 py-3 ring-1 ring-stone-200" placeholder="مثلاً: عبد الله" />
          </label>
          <div>
            <div className="mb-2 text-sm font-bold text-stone-600">حجم خط المصحف</div>
            <div className="flex gap-2">
              {FONT_SIZES.map((_, i) => (
                <button key={i} onClick={() => setSetting("font", i)} className={`chip flex-1 ${s.font === i ? "bg-brand-700 text-white ring-brand-700" : "bg-white ring-stone-200"}`}>
                  {ar(i + 1)}
                </button>
              ))}
            </div>
            <p className="quran mt-2 rounded-2xl bg-paper px-3 !text-center">{Q().ayat[1]}</p>
          </div>
          <label className="block">
            <span className="mb-1 block text-sm font-bold text-stone-600">القارئ (للاستماع — يحتاج إنترنت)</span>
            <select value={s.reciter} onChange={(e) => setSetting("reciter", e.target.value)} className="w-full rounded-2xl bg-stone-50 px-4 py-3 ring-1 ring-stone-200">
              {RECITERS.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="mb-1 block text-sm font-bold text-stone-600">وِردك اليومي من التسميع (عدد الآيات)</span>
            <select value={s.dailyGoal} onChange={(e) => setSetting("dailyGoal", +e.target.value)} className="w-full rounded-2xl bg-stone-50 px-4 py-3 ring-1 ring-stone-200">
              {[5, 10, 15, 20, 30, 50, 100].map((n) => (
                <option key={n} value={n}>
                  {ar(n)} آية
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="card space-y-4 p-4">
          <Toggle on={s.tajweed} onChange={(v) => setSetting("tajweed", v)} label="ألوان التجويد" sub="تلوين أحكام التجويد في المصحف وفي التسميع" />
          <div>
            <div className="mb-2 text-sm font-bold text-stone-600">الكلمات المخفية في التسميع غيباً</div>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  ["none", "مخفية تماماً"],
                  ["letter", "أول حرف فقط"],
                ] as const
              ).map(([k, l]) => (
                <button key={k} onClick={() => setSetting("peek", k)} className={`chip ${s.peek === k ? "bg-brand-700 text-white ring-brand-700" : "bg-white ring-stone-200"}`} data-testid={`peek-${k}`}>
                  {l}
                </button>
              ))}
            </div>
          </div>
          <div>
            <div className="mb-2 text-sm font-bold text-stone-600">المظهر</div>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  ["auto", "تلقائي"],
                  ["light", "فاتح"],
                  ["dark", "ليلي"],
                ] as const
              ).map(([k, l]) => (
                <button key={k} onClick={() => setSetting("theme", k)} className={`chip ${s.theme === k ? "bg-brand-700 text-white ring-brand-700" : "bg-white ring-stone-200"}`} data-testid={`theme-${k}`}>
                  {l}
                </button>
              ))}
            </div>
          </div>
          <label className="block">
            <span className="mb-1 block text-sm font-bold text-stone-600">أقصى عدد من الصفحات الجديدة في مراجعة اليوم</span>
            <select value={s.perDay} onChange={(e) => setSetting("perDay", +e.target.value)} className="w-full rounded-2xl bg-stone-50 px-4 py-3 ring-1 ring-stone-200">
              {[3, 5, 10, 15, 20, 30, 40].map((n) => (
                <option key={n} value={n}>
                  {ar(n)} صفحات
                </option>
              ))}
            </select>
          </label>
        </div>
        <EngineCard />
        <div className="card divide-y divide-stone-100 px-4">
          <Toggle on={s.record} onChange={(v) => setSetting("record", v)} label="تسجيل تلاوتي" sub="تسمعها بعد التسميع لتعرف موضع الخطأ (آخر ١٥ تلاوة، على جهازك فقط)" />
          <Toggle on={s.sound} onChange={(v) => setSetting("sound", v)} label="صوت التنبيه عند الخطأ" />
          <Toggle on={s.vibrate} onChange={(v) => setSetting("vibrate", v)} label="الاهتزاز عند الخطأ" sub="على الأندرويد (الآيفون لا يسمح بالاهتزاز من المتصفح)" />
          <Toggle on={s.stopOnError} onChange={(v) => setSetting("stopOnError", v)} label="التوقف عند كل خطأ" />
          <Toggle on={s.firstWord} onChange={(v) => setSetting("firstWord", v)} label="إظهار أول كلمة من كل آية" />
        </div>
        <div className="card space-y-3 p-4">
          <div className="font-bold text-brand-900">نسخة احتياطية</div>
          <p className="text-xs text-stone-500">بياناتك (السجل والمحفوظات والعلامات) محفوظة على هذا الجهاز فقط. احفظ نسخة لنقلها إلى جهاز آخر.</p>
          <div className="grid grid-cols-2 gap-3">
            <button
              className="btn-soft"
              onClick={() => {
                const b = new Blob([exportBackup()], { type: "application/json" });
                const a = document.createElement("a");
                a.href = URL.createObjectURL(b);
                a.download = `rafiq-alhifz-${new Date().toISOString().slice(0, 10)}.json`;
                a.click();
                setTimeout(() => URL.revokeObjectURL(a.href), 5000);
              }}
            >
              حفظ نسخة
            </button>
            <button className="btn-soft" onClick={() => file.current?.click()}>
              استعادة نسخة
            </button>
          </div>
          <input
            ref={file}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (!f) return;
              try {
                importBackup(await f.text());
                toast("استُعيدت النسخة");
              } catch {
                toast("الملف غير صالح");
              }
            }}
          />
          <button
            className="w-full py-2 text-sm font-bold text-rose-600"
            onClick={() => {
              if (confirm("حذف كل السجل والمحفوظات والعلامات من هذا الجهاز؟")) {
                resetAll();
                toast("حُذفت البيانات");
              }
            }}
          >
            حذف كل البيانات
          </button>
        </div>
        <div className="card space-y-2 p-4 text-xs leading-6 text-stone-600">
          <div className="text-sm font-bold text-brand-900">عن التطبيق</div>
          <p>
            نص المصحف: الرسم العثماني برواية حفص عن عاصم من مجمع الملك فهد لطباعة المصحف الشريف (عبر موسوعة القرآن الكريم QuranEnc)، وقد طوبق حرفاً حرفاً مع نسخة المجمع الإصدار ١٣ في جميع الآيات (٦٢٣٦ آية)، وأرقام الصفحات على مصحف المدينة (٦٠٤ صفحات).
          </p>
          <p>الخط: Amiri Quran (رخصة SIL OFL). التلاوات الصوتية من موقع everyayah.com.</p>
          <p>
            التعرّف على الصوت: {canListen() ? "مدعوم في هذا المتصفح" : "غير مدعوم في هذا المتصفح"} — يستخدم خدمة التعرّف على الكلام في الجهاز (Google على الأندرويد، Apple على الآيفون) ويحتاج غالباً إلى اتصال بالإنترنت. قد يخطئ أحياناً في سماع بعض الكلمات، فإن نبّهك على كلمة قرأتها صحيحة فاختر «متسامحة» من دقة المتابعة.
          </p>
          <p className="text-stone-400">رفيق الحفظ — الإصدار ١٫٠</p>
        </div>
      </div>
    </div>
  );
}

function EngineCard() {
  const s = useStore((x) => x.settings);
  const ms = useModelState();
  const [, refresh] = useState(0);
  const ok = canRunModel();
  const pct = ms.total ? Math.round((ms.loaded / ms.total) * 100) : 0;
  return (
    <div className="card space-y-3 p-4" data-testid="engine-card">
      <div>
        <div className="font-bold text-brand-900">محرّك السماع</div>
        <p className="text-xs leading-6 text-stone-500">محرّك رفيق مدرَّب على تلاوة القرآن ويعمل داخل هاتفك بلا إنترنت بعد تنزيله مرة واحدة، فهو أسرع وأدقّ من خدمة الهاتف العامة.</p>
      </div>
      {[...MODELS.map((m) => ({ id: m.id, name: `محرّك رفيق — ${m.name}`, note: `${m.note} · ${m.size}` })), { id: "device" as const, name: "خدمة الهاتف", note: "التعرّف العام في الهاتف (يحتاج إنترنت، أبطأ وأقل دقة في القرآن)" }].map((m) => {
        const sel = s.engine === m.id;
        const isModel = m.id !== "device";
        const have = isModel && modelDownloaded(m.id);
        const loadingThis = isModel && ms.id === m.id && ms.status === "loading";
        return (
          <div key={m.id} className={`rounded-2xl p-3 ring-1 ${sel ? "bg-brand-50 ring-brand-600" : "bg-white ring-stone-200"}`}>
            <button disabled={isModel && !ok} onClick={() => setSetting("engine", m.id)} className="flex w-full items-start gap-3 text-start disabled:opacity-50">
              <span className={`mt-1 grid size-5 shrink-0 place-items-center rounded-full ring-2 ${sel ? "ring-brand-600" : "ring-stone-300"}`}>{sel && <span className="size-2.5 rounded-full bg-brand-600" />}</span>
              <span className="min-w-0 flex-1">
                <span className="block font-bold">{m.name}</span>
                <span className="block text-xs text-stone-500">{m.note}</span>
              </span>
            </button>
            {isModel && ok && (
              <div className="mt-2 flex items-center gap-2 ps-8 text-xs">
                {loadingThis ? (
                  <div className="flex-1">
                    <div className="h-2 overflow-hidden rounded-full bg-stone-200">
                      <div className="h-full bg-brand-600 transition-all" style={{ width: `${pct}%` }} />
                    </div>
                    <div className="mt-1 text-stone-500">جارٍ التنزيل والتجهيز… {ar(pct)}٪</div>
                  </div>
                ) : have ? (
                  <>
                    <span className="font-bold text-brand-700">✓ منزَّل على الجهاز</span>
                    <button
                      className="ms-auto text-rose-600 underline"
                      onClick={async () => {
                        await deleteModel(m.id as (typeof MODELS)[number]["id"]);
                        refresh((x) => x + 1);
                        toast("حُذف المحرّك من الجهاز");
                      }}
                    >
                      حذف
                    </button>
                  </>
                ) : (
                  <button
                    className="chip bg-brand-700 text-white ring-brand-700"
                    data-testid={`dl-${m.id}`}
                    onClick={() =>
                      loadModel(m.id as (typeof MODELS)[number]["id"])
                        .then(() => {
                          refresh((x) => x + 1);
                          toast("المحرّك جاهز ✓");
                        })
                        .catch(() => toast("تعذّر التنزيل — تأكد من الإنترنت"))
                    }
                  >
                    تنزيل الآن
                  </button>
                )}
              </div>
            )}
          </div>
        );
      })}
      {ms.status === "error" && <p className="text-xs text-rose-600">خطأ: {ms.error}</p>}
      {!ok && <p className="text-xs text-amber-700">هذا المتصفح لا يدعم محرّك رفيق؛ ستُستخدم خدمة الهاتف.</p>}
      {s.engine === "device" && !canListen() && <p className="text-xs text-amber-700">خدمة الهاتف غير متاحة في هذا المتصفح.</p>}
    </div>
  );
}
