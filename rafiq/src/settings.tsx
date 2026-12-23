import { useRef, useState, type ReactNode } from "react";
import { Q, ar } from "./quran";
import { exportBackup, importBackup, resetAll, setSetting, useStore } from "./store";
import { RECITERS } from "./audio";
import { Icon, Toggle, TopBar, back, go, toast } from "./ui";
import { canListen } from "./listen";
import { MODELS, canRunModel, deleteModel, loadModel, modelDownloaded, useModelState } from "./asr/engine";

export const FONT_SIZES = [22, 25, 28, 32, 36];

type Sub = "recite" | "listen" | "mushaf" | "hidden" | "theme" | "goals" | "data" | "about";
const TITLES: Record<Sub, string> = {
  recite: "التسميع",
  listen: "الاستماع",
  mushaf: "المصحف والتجويد",
  hidden: "الآيات المخفية",
  theme: "المظهر",
  goals: "الأهداف اليومية",
  data: "بياناتي",
  about: "عن التطبيق",
};

/** one row of a settings list: icon, label, current value, arrow */
function Row({ icon, label, value, to, tone = "text-stone-800", testid }: { icon: string; label: string; value?: string; to: string; tone?: string; testid?: string }) {
  return (
    <button onClick={() => go(to)} className="flex w-full items-center gap-3.5 py-3.5 text-start" data-testid={testid}>
      <Icon name={icon} className={`size-6 shrink-0 ${tone}`} />
      <span className={`flex-1 text-[17px] ${tone}`}>{label}</span>
      {value && <span className="text-[15px] text-stone-400">{value}</span>}
      <Icon name="back" className="size-5 shrink-0 text-stone-300" />
    </button>
  );
}
function Group({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <section>
      {title && <div className="mb-2 px-2 text-[15px] text-stone-500">{title}</div>}
      <div className="divide-y divide-stone-100 rounded-3xl bg-white px-4 ring-1 ring-stone-200/70 [&>*]:ps-0">{children}</div>
    </section>
  );
}
function Choice<T extends string | number>({ value, options, onChange, testid }: { value: T; options: readonly (readonly [T, string, string?])[]; onChange: (v: T) => void; testid?: string }) {
  return (
    <div className="divide-y divide-stone-100 rounded-3xl bg-white px-4 ring-1 ring-stone-200/70">
      {options.map(([k, l, sub]) => (
        <button key={String(k)} onClick={() => onChange(k)} className="flex w-full items-center gap-3 py-3.5 text-start" data-testid={testid ? `${testid}-${k}` : undefined}>
          <span className="flex-1">
            <span className="block text-[17px]">{l}</span>
            {sub && <span className="block text-xs text-stone-500">{sub}</span>}
          </span>
          {value === k && <Icon name="check" className="size-6 text-brand-600" />}
        </button>
      ))}
    </div>
  );
}

export function SettingsPage({ sub }: { sub?: string }) {
  const s = useStore((x) => x.settings);
  if (sub && sub in TITLES)
    return (
      <div className="pb-28">
        <TopBar title={TITLES[sub as Sub]} onBack={() => back("#/settings")} />
        <div className="space-y-5 px-4">
          <SubPage sub={sub as Sub} />
        </div>
      </div>
    );
  const theme = { auto: "تلقائي", light: "فاتح", dark: "ليلي" }[s.theme];
  const reciter = RECITERS.find((r) => r.id === s.reciter)?.name ?? "";
  return (
    <div className="pb-28" data-testid="settings">
      <h1 className="px-5 pt-[max(20px,env(safe-area-inset-top))] pb-4 text-4xl font-bold text-stone-900">الإعدادات</h1>
      <div className="no-scrollbar mb-6 flex snap-x gap-3 overflow-x-auto px-4">
        <button onClick={() => go("#/test")} className="relative w-[82%] shrink-0 snap-start overflow-hidden rounded-3xl bg-gradient-to-l from-rose-50 to-violet-100 p-5 text-start ring-1 ring-rose-100">
          <div className="text-lg font-bold text-stone-900">جديد: اختبرني</div>
          <p className="mt-1 text-sm leading-6 text-stone-600">اختبر حفظك من أي موضع في القرآن، وابنِ الثقة في تسميعك.</p>
          <span className="mt-3 inline-block rounded-full bg-gold-300 px-5 py-2 text-sm font-bold text-stone-900">اختبر نفسك</span>
          <Icon name="sparkle" className="absolute -bottom-3 -left-3 size-24 text-violet-300/70" />
        </button>
        <button onClick={() => go("#/read/1")} className="relative w-[82%] shrink-0 snap-start overflow-hidden rounded-3xl bg-gradient-to-l from-sky-50 to-sky-100 p-5 text-start ring-1 ring-sky-100">
          <div className="text-lg font-bold text-stone-900">التفاسير والتراجم</div>
          <p className="mt-1 text-sm leading-6 text-stone-600">اضغط مطوّلاً على أي آية في المصحف: ٩ تفاسير و١٢ ترجمة.</p>
          <span className="mt-3 inline-block rounded-full bg-white px-5 py-2 text-sm font-bold text-sky-800">افتح المصحف</span>
          <Icon name="book" className="absolute -bottom-3 -left-3 size-24 text-sky-300/70" />
        </button>
      </div>
      <div className="space-y-6 px-4">
        <Group title="التجارب">
          <Row icon="mic" label="التسميع" to="#/settings/recite" testid="set-recite" />
          <Row icon="headphones" label="الاستماع" value={reciter} to="#/settings/listen" />
        </Group>
        <Group title="مظهر المصحف">
          <Row icon="book" label="المصحف والتجويد" value={s.tajweed ? "بالتجويد" : "بدون تجويد"} to="#/settings/mushaf" testid="set-mushaf" />
          <Row icon="eye" label="الآيات المخفية" value={s.peek === "letter" ? "أول حرف" : "مخفية"} to="#/settings/hidden" />
        </Group>
        <Group title="المظهر">
          <Row icon="sparkle" label="المظهر" value={theme} to="#/settings/theme" testid="set-theme" />
          <Row icon="target" label="الأهداف اليومية" value={`${ar(s.dailyGoal)} آية`} to="#/settings/goals" />
        </Group>
        <Group title="البيانات">
          <Row icon="list" label="بياناتي ونسخة احتياطية" to="#/settings/data" />
          <Row icon="star" label="عن التطبيق" to="#/settings/about" />
        </Group>
      </div>
    </div>
  );
}

function SubPage({ sub }: { sub: Sub }) {
  const s = useStore((x) => x.settings);
  const file = useRef<HTMLInputElement>(null);
  if (sub === "recite")
    return (
      <>
        <div className="divide-y divide-stone-100 rounded-3xl bg-white px-4 ring-1 ring-stone-200/70">
          <Toggle on={s.sound} onChange={(v) => setSetting("sound", v)} label="الجرس والتنبيهات الصوتية" sub="جرس عند بدء القراءة، وصوت عند الخطأ" />
          <Toggle on={s.record} onChange={(v) => setSetting("record", v)} label="تسجيل تلاوتي" sub="تسمعها بعد التسميع (آخر ١٥ تلاوة، على جهازك فقط)" />
          <Toggle on={s.vibrate} onChange={(v) => setSetting("vibrate", v)} label="الاهتزاز عند الخطأ" sub="على الأندرويد" />
          <Toggle on={s.stopOnError} onChange={(v) => setSetting("stopOnError", v)} label="التوقف عند كل خطأ" />
          <Toggle on={s.firstWord} onChange={(v) => setSetting("firstWord", v)} label="إظهار أول كلمة من كل آية" />
        </div>
      </>
    );
  if (sub === "listen")
    return (
      <section>
        <div className="mb-2 px-2 text-[15px] text-stone-500">القارئ (يحتاج إنترنت أول مرة)</div>
        <Choice value={s.reciter} onChange={(v) => setSetting("reciter", v)} options={RECITERS.map((r) => [r.id, r.name] as const)} />
      </section>
    );
  if (sub === "mushaf")
    return (
      <>
        <Choice
          value={s.tajweed ? "t" : "p"}
          onChange={(v) => setSetting("tajweed", v === "t")}
          testid="mushaf"
          options={
            [
              ["p", "مصحف المدينة", "خط مجمع الملك فهد بالأسود"],
              ["t", "مصحف التجويد", "الخط نفسه بألوان أحكام التجويد"],
            ] as const
          }
        />
        <p className="px-2 text-xs leading-6 text-stone-500">يظهر في القراءة وفي التسميع. تُحمَّل خطوط كل صفحة عند فتحها أول مرة ثم تبقى على جهازك.</p>
      </>
    );
  if (sub === "hidden")
    return (
      <Choice
        value={s.peek}
        onChange={(v) => setSetting("peek", v)}
        testid="peek"
        options={
          [
            ["none", "مخفية تماماً", "أسطر فارغة مع أرقام الآيات"],
            ["letter", "أول حرف فقط", "عون على التذكّر"],
          ] as const
        }
      />
    );
  if (sub === "theme")
    return (
      <Choice
        value={s.theme}
        onChange={(v) => setSetting("theme", v)}
        testid="theme"
        options={
          [
            ["auto", "تلقائي", "حسب إعداد الهاتف"],
            ["light", "فاتح"],
            ["dark", "ليلي"],
          ] as const
        }
      />
    );
  if (sub === "goals")
    return (
      <>
        <label className="block rounded-3xl bg-white p-4 ring-1 ring-stone-200/70">
          <span className="mb-1 block text-sm text-stone-500">اسمك (للترحيب)</span>
          <input value={s.name} onChange={(e) => setSetting("name", e.target.value)} className="w-full rounded-2xl bg-stone-50 px-4 py-3 ring-1 ring-stone-200" placeholder="مثلاً: عبد الله" />
        </label>
        <section>
          <div className="mb-2 px-2 text-[15px] text-stone-500">وِردك اليومي من التسميع</div>
          <Choice value={s.dailyGoal} onChange={(v) => setSetting("dailyGoal", v)} options={[5, 10, 15, 20, 30, 50, 100].map((n) => [n, `${ar(n)} آية`] as const)} />
        </section>
        <section>
          <div className="mb-2 px-2 text-[15px] text-stone-500">أقصى عدد من الصفحات الجديدة في مراجعة اليوم</div>
          <Choice value={s.perDay} onChange={(v) => setSetting("perDay", v)} options={[3, 5, 10, 15, 20, 30, 40].map((n) => [n, `${ar(n)} صفحات`] as const)} />
        </section>
      </>
    );
  if (sub === "data")
    return (
      <div className="space-y-3 rounded-3xl bg-white p-4 ring-1 ring-stone-200/70">
        <p className="text-sm leading-6 text-stone-500">بياناتك (السجل والمحفوظات والعلامات) محفوظة على هذا الجهاز. احفظ نسخة لنقلها إلى جهاز آخر.</p>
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
        <button className="w-full py-2 text-sm font-bold text-stone-700" onClick={() => go("#/history")}>
          سجل التسميع وحذفه
        </button>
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
    );
  return (
    <div className="space-y-2 rounded-3xl bg-white p-4 text-xs leading-6 text-stone-600 ring-1 ring-stone-200/70">
      <p>
        نص المصحف: الرسم العثماني برواية حفص عن عاصم من مجمع الملك فهد لطباعة المصحف الشريف، وقد طوبق حرفاً حرفاً مع نسخة المجمع في جميع الآيات (٦٢٣٦ آية).
      </p>
      <p>خطوط المصحف وتخطيط الصفحات: مصحف المدينة النبوية (خطوط مجمع الملك فهد QPC V2، وخط التجويد QPC V4). التفاسير والتراجم من مصادرها المذكورة في كل تفسير. التلاوات الصوتية من everyayah.com.</p>
      <p>التعرّف على الصوت: محرّك القرآن على جهازك{canListen() ? "، أو خدمة المتصفح" : ""}.</p>
      <p className="text-stone-400">رفيق الحفظ — الإصدار ٢٫٠ · {ar(Q().ayat.length)} آية</p>
    </div>
  );
}

