import { useRef, useState, type ReactNode } from "react";
import { Q, ar, suraName } from "./quran";
import { importBackup, resetAll, setSetting, useStore } from "./store";
import { RECITERS, clearDownloads, downloadedCount, isDownloaded, removeSura } from "./audio";
import { LIBRARY } from "./reader";
import { LIB_MB, bump, deleteLib, deleteReciter, downloadLib, downloadReciter, libDownloaded, reciterMB, stopJob, suraCount, useJob } from "./downloads";
import { Icon, Toggle, TopBar, back, go, toast } from "./ui";
import { EN, L, LANG, setLang } from "./i18n";
import { BackupCard, EngineBanner, addReminder, reminderTime, saveBackup } from "./extras";
import { TodayGroup } from "./home";

export const FONT_SIZES = [22, 25, 28, 32, 36];

type Sub = "downloads" | "recite" | "listen" | "mushaf" | "hidden" | "theme" | "goals" | "data" | "about" | "lang" | "remind";
const TITLES: Record<Sub, string> = {
  downloads: L("التنزيلات", "Downloads"),
  recite: L("التسميع", "Recitation"),
  listen: L("الاستماع", "Listening"),
  mushaf: L("المصحف والتجويد", "Mushaf & tajweed"),
  hidden: L("الآيات المخفية", "Hidden ayat"),
  theme: L("المظهر", "Appearance"),
  goals: L("الأهداف اليومية", "Daily goals"),
  data: L("بياناتي", "My data"),
  about: L("عن التطبيق", "About"),
  lang: L("اللغة", "Language"),
  remind: L("التذكير اليومي", "Daily reminder"),
};

/** one row of a settings list: icon, label, current value, arrow */
function Row({ icon, label, value, to, tone = "text-stone-800", testid }: { icon: string; label: string; value?: string; to: string; tone?: string; testid?: string }) {
  return (
    <button onClick={() => go(to)} className="flex w-full items-center gap-3.5 py-3.5 text-start" data-testid={testid}>
      <Icon name={icon} className={`size-6 shrink-0 ${tone}`} />
      <span className={`flex-1 text-[17px] ${tone}`}>{label}</span>
      {value && <span className="text-[15px] text-stone-400">{value}</span>}
      <Icon name="next" className="size-5 shrink-0 text-stone-300" />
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
  const theme = { auto: L("تلقائي", "Automatic"), light: L("فاتح", "Light"), dark: L("ليلي", "Dark") }[s.theme];
  const reciter = RECITERS.find((r) => r.id === s.reciter)?.name ?? "";
  return (
    <div className="pb-28" data-testid="settings">
      <h1 className="px-5 pt-[max(20px,env(safe-area-inset-top))] pb-4 text-4xl font-bold text-stone-900">{L("الإعدادات", "Settings")}</h1>
      <div className="space-y-6 px-4">
        <EngineBanner />
        <TodayGroup />
        <BackupCard />
        <Group title={L("الحساب", "Account")}>
          <Row icon="users" label={L("مع شيخي", "My teacher")} value={L("المدرسة والمزامنة", "School & sync")} to="#/school" testid="go-school" />
          <Row icon="list" label={L("بياناتي ونسخة احتياطية", "My data & backup")} to="#/settings/data" />
        </Group>
        <Group title={L("المصحف", "Mushaf")}>
          <Row icon="book" label={L("المظهر والقراءة", "Appearance & reading")} value={s.tajweed ? L("بالتجويد", "Tajweed") : L("بدون تجويد", "Plain")} to="#/settings/mushaf" testid="set-mushaf" />
          <Row icon="headphones" label={L("الاستماع والقارئ", "Listening & reciter")} value={reciter} to="#/settings/listen" />
          <Row icon="download" label={L("التنزيلات", "Downloads")} value={L("التلاوات والتفاسير والتراجم", "Recitations, tafsirs, translations")} to="#/settings/downloads" testid="set-downloads" />
          <Row icon="sparkle" label={L("المظهر", "Theme")} value={theme} to="#/settings/theme" testid="set-theme" />
          <Row icon="bulb" label={L("أحكام التجويد", "Tajweed rules")} to="#/tajweed" />
        </Group>
        <Group title={L("الحفظ والتسميع", "Memorization")}>
          <Row icon="mic" label={L("إعدادات التسميع", "Recitation settings")} to="#/settings/recite" testid="set-recite" />
          <Row icon="eye" label={L("الآيات المخفية", "Hidden ayat")} value={s.peek === "letter" ? L("أول حرف", "First letter") : L("مخفية", "Hidden")} to="#/settings/hidden" />
          <Row icon="bulb" label={L("اختبرني", "Test me")} to="#/test" testid="go-test" />
          <Row icon="target" label={L("خطة الحفظ", "Memorization plan")} to="#/plan" testid="go-plan" />
          <Row icon="book" label={L("ختمة القراءة", "Reading khatma")} to="#/khatma" testid="go-khatma" />
        </Group>
        <Group title={L("التذكير والتقدم", "Reminders & progress")}>
          <Row icon="clock" label={L("التذكير اليومي", "Daily reminder")} value={reminderTime() ?? L("غير مفعّل", "Off")} to="#/settings/remind" testid="set-remind" />
          <Row icon="target" label={L("الأهداف اليومية", "Daily goals")} value={L(`${ar(s.dailyGoal)} آية`, `${s.dailyGoal} ayat`)} to="#/settings/goals" />
          <Row icon="clock" label={L("سجل التسميع", "Recitation history")} to="#/history" />
          <Row icon="chart" label={L("إحصائياتي", "My statistics")} to="#/stats" />
          <Row icon="star" label={L("إنجازاتي", "Achievements")} to="#/badges" />
        </Group>
        <Group title={L("عام", "General")}>
          <Row icon="globe" label={L("اللغة", "Language")} value={EN ? "English" : "العربية"} to="#/settings/lang" testid="set-lang" />
          <Row icon="star" label={L("عن التطبيق", "About")} to="#/settings/about" />
        </Group>
      </div>
    </div>
  );
}

function SubPage({ sub }: { sub: Sub }) {
  const s = useStore((x) => x.settings);
  const file = useRef<HTMLInputElement>(null);
  if (sub === "remind") return <RemindForm />;
  if (sub === "downloads") return <DownloadsPage />;
  if (sub === "lang")
    return (
      <>
        <Choice
          value={LANG}
          onChange={(v) => v !== LANG && setLang(v)}
          testid="lang"
          options={
            [
              ["ar", "العربية", "واجهة التطبيق بالعربية"],
              ["en", "English", "The app in English (the Quran stays in Arabic)"],
            ] as const
          }
        />
      </>
    );
  if (sub === "recite")
    return (
      <>
        <section>
          <div className="mb-2 px-2 text-[15px] text-stone-500">{L("طريقة التسميع (زر «تسميع» يبدأ من صفحتك مباشرة)", "How you recite (the Recite button starts on your page)")}</div>
          <Choice
            value={s.reciteMode ?? "voice"}
            onChange={(v) => setSetting("reciteMode", v)}
            testid="rmode"
            options={[
              ["voice", L("تسميع بالصوت", "By voice"), L("تقرأ والتطبيق يتابعك وينبّهك عند الخطأ", "You recite; the app follows and flags mistakes")],
              ["self", L("تسميع ذاتي", "By yourself"), L("تكشف الكلمات بنفسك وتعلّم أخطاءك", "You reveal the words and mark your mistakes")],
            ] as const}
          />
        </section>
        <section>
          <div className="mb-2 px-2 text-[15px] text-stone-500">{L("الآيات أثناء التسميع", "The ayat while reciting")}</div>
          <Choice
            value={s.reciteShow ?? "hide"}
            onChange={(v) => setSetting("reciteShow", v)}
            testid="rshow"
            options={[
              ["hide", L("مخفية (حفظ)", "Hidden (memorization)")],
              ["follow", L("ظاهرة (تلاوة)", "Shown (reading)")],
            ] as const}
          />
        </section>
        <section>
          <div className="mb-2 px-2 text-[15px] text-stone-500">{L("دقة تصحيح الكلمات", "How strictly words are checked")}</div>
          <Choice
            value={s.precision ?? 1}
            onChange={(v) => setSetting("precision", v)}
            testid="prec"
            options={[
              [0, L("دقيقة", "Strict"), L("أي اختلاف في الكلمة خطأ", "Any difference is a mistake")],
              [1, L("عادية (يُنصح بها)", "Normal (recommended)"), L("تكشف الكلمة الخطأ ولو تشابهت (يعلمون/يعملون)", "Catches a wrong word even when it looks alike")],
              [2, L("متساهلة", "Lenient"), L("تتجاوز الكلمات المتقاربة — قد تفوتها أخطاء", "Lets close words pass — may miss mistakes")],
            ] as const}
          />
        </section>
        <div className="divide-y divide-stone-100 rounded-3xl bg-white px-4 ring-1 ring-stone-200/70">
          <Toggle on={s.sound} onChange={(v) => setSetting("sound", v)} label={L("الجرس والتنبيهات الصوتية", "Bell and sounds")} sub={L("جرس عند بدء القراءة، وصوت عند الخطأ", "A bell when you start, a sound on a mistake")} />
          <Toggle on={s.record} onChange={(v) => setSetting("record", v)} label={L("تسجيل تلاوتي", "Record my recitation")} sub={L("تسمعها بعد التسميع (آخر 15 تلاوة، على جهازك فقط)", "Listen to it afterwards (last 15, on this device only)")} />
          <Toggle on={s.vibrate} onChange={(v) => setSetting("vibrate", v)} label={L("الاهتزاز عند الخطأ", "Vibrate on a mistake")} sub={L("على الأندرويد", "On Android")} />
          <Toggle on={s.stopOnError} onChange={(v) => setSetting("stopOnError", v)} label={L("التوقف عند كل خطأ", "Stop at every mistake")} />
          <Toggle on={s.firstWord} onChange={(v) => setSetting("firstWord", v)} label={L("إظهار أول كلمة من كل آية", "Show the first word of each ayah")} />
        </div>
      </>
    );
  if (sub === "listen")
    return (
      <section>
        <div className="mb-2 px-2 text-[15px] text-stone-500">{L("محرك الاستماع في التسميع", "Listening engine for recitation")}</div>
        <Choice
          value={s.listen ?? "fast"}
          onChange={(v) => setSetting("listen", v)}
          testid="listen-engine"
          options={
            [
              ["fast", L("سريع ودقيق (جوجل)", "Fast and accurate (Google)"), L("يحتاج إنترنت، وبدونه ينتقل وحده إلى محرك الجوال", "Needs internet; without it, switches by itself to the phone's engine")],
              ["phone", L("على الجوال", "On the phone"), L("يعمل بلا إنترنت، أبطأ ويحتاج جوالاً قوياً", "Works offline; slower, needs a strong phone")],
            ] as const
          }
        />
        <div className="mb-2 mt-4 px-2 text-[15px] text-stone-500">{L("القارئ (يحتاج إنترنت أول مرة)", "Reciter (needs internet the first time)")}</div>
        <Choice value={s.reciter} onChange={(v) => setSetting("reciter", v)} options={RECITERS.map((r) => [r.id, r.name] as const)} />
        <Downloads />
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
              ["p", L("مصحف المدينة", "Madinah mushaf"), L("خط مجمع الملك فهد بالأسود", "King Fahd Complex script, in black")],
              ["t", L("مصحف التجويد", "Tajweed mushaf"), L("الخط نفسه بألوان أحكام التجويد", "The same script with tajweed colours")],
            ] as const
          }
        />
        <p className="px-2 text-xs leading-6 text-stone-500">{L("يظهر في القراءة وفي التسميع. تُحمَّل خطوط كل صفحة عند فتحها أول مرة ثم تبقى على جهازك.", "Used for reading and recitation. Each page's font loads the first time it opens, then stays on your device.")}</p>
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
            ["none", L("مخفية تماماً", "Fully hidden"), L("أسطر فارغة مع أرقام الآيات", "Empty lines with the ayah numbers")],
            ["letter", L("أول حرف فقط", "First letter only"), L("عون على التذكّر", "A help to remember")],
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
            ["auto", L("تلقائي", "Automatic"), L("حسب إعداد الهاتف", "As the phone is set")],
            ["light", L("فاتح", "Light")],
            ["dark", L("ليلي", "Dark")],
          ] as const
        }
      />
    );
  if (sub === "goals")
    return (
      <>
        <label className="block rounded-3xl bg-white p-4 ring-1 ring-stone-200/70">
          <span className="mb-1 block text-sm text-stone-500">{L("اسمك (للترحيب)", "Your name (for the greeting)")}</span>
          <input value={s.name} onChange={(e) => setSetting("name", e.target.value)} className="w-full rounded-2xl bg-stone-50 px-4 py-3 ring-1 ring-stone-200" placeholder={L("مثلاً: عبد الله", "e.g. Abdullah")} />
        </label>
        <section>
          <div className="mb-2 px-2 text-[15px] text-stone-500">{L("وِردك اليومي من التسميع", "Your daily recitation goal")}</div>
          <Choice value={s.dailyGoal} onChange={(v) => setSetting("dailyGoal", v)} options={[5, 10, 15, 20, 30, 50, 100].map((n) => [n, L(`${ar(n)} آية`, `${n} ayat`)] as const)} />
        </section>
        <section>
          <div className="mb-2 px-2 text-[15px] text-stone-500">{L("أقصى عدد من الصفحات الجديدة في مراجعة اليوم", "Most new pages in a day's review")}</div>
          <Choice value={s.perDay} onChange={(v) => setSetting("perDay", v)} options={[3, 5, 10, 15, 20, 30, 40].map((n) => [n, L(`${ar(n)} صفحات`, `${n} pages`)] as const)} />
        </section>
      </>
    );
  if (sub === "data")
    return (
      <div className="space-y-3 rounded-3xl bg-white p-4 ring-1 ring-stone-200/70">
        <p className="text-sm leading-6 text-stone-500">{L("بياناتك (السجل والمحفوظات والعلامات) محفوظة على هذا الجهاز فقط. احفظ نسخة كل أسبوع في «الملفات» أو iCloud، فإذا غيّرت هاتفك أو مُسحت بيانات المتصفح استعدتها من هنا.", "Your data (history, memorized pages, bookmarks) is only on this device. Save a copy weekly to Files or iCloud; if you change phones or the browser data is cleared, restore it here.")}</p>
        <div className="grid grid-cols-2 gap-3">
          <button
            className="btn-soft"
            onClick={saveBackup}
          >
            {L("حفظ نسخة", "Save a copy")}
          </button>
          <button className="btn-soft" onClick={() => file.current?.click()}>
            {L("استعادة نسخة", "Restore a copy")}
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
              toast(L("استُعيدت النسخة", "Copy restored"));
            } catch {
              toast(L("الملف غير صالح", "Not a valid file"));
            }
          }}
        />
        <button className="w-full py-2 text-sm font-bold text-stone-700" onClick={() => go("#/history")}>
          {L("سجل التسميع وحذفه", "Recitation history")}
        </button>
        <button
          className="w-full py-2 text-sm font-bold text-rose-600"
          onClick={() => {
            if (confirm(L("حذف كل السجل والمحفوظات والعلامات من هذا الجهاز؟", "Delete all history, memorized pages and bookmarks from this device?"))) {
              resetAll();
              toast(L("حُذفت البيانات", "Data deleted"));
            }
          }}
        >
          {L("حذف كل البيانات", "Delete all data")}
        </button>
      </div>
    );
  return (
    <div className="space-y-2 rounded-3xl bg-white p-4 text-xs leading-6 text-stone-600 ring-1 ring-stone-200/70">
      <p>
        {L(
          "نص المصحف: الرسم العثماني برواية حفص عن عاصم من مجمع الملك فهد لطباعة المصحف الشريف، وقد طوبق حرفاً حرفاً مع نسخة المجمع في جميع الآيات (6236 آية).",
          "Quran text: the Uthmani script, Hafs from Asim, from the King Fahd Complex for the Printing of the Holy Quran, checked letter by letter against the Complex's copy in all 6236 ayat.",
        )}
      </p>
      <p>
        {L(
          "خطوط المصحف وتخطيط الصفحات: مصحف المدينة النبوية (خطوط مجمع الملك فهد QPC). التفاسير والتراجم من مصادرها المذكورة في كل تفسير. التلاوات الصوتية من everyayah.com.",
          "Mushaf fonts and page layout: the Madinah mushaf (King Fahd Complex QPC fonts). Tafsirs and translations from the sources named with each. Recitations from everyayah.com.",
        )}
      </p>
      <p>{L("التعرّف على الصوت: محرّك القرآن على جهازك.", "Listening: the Quran recognizer runs on your device.")}</p>
      <p className="!mt-4 rounded-2xl bg-brand-50 p-3 text-center text-sm leading-7 font-bold text-brand-800" data-testid="author">
        {L("صُمِّم هذا التطبيق وأُنشئ بواسطة رائد قنديل، خدمةً لكتاب الله وأهله. نسأل الله أن يتقبّله وينفع به.", "Designed and made by Raed Kandel, in service of the Book of Allah and its people. May Allah accept it and make it beneficial.")}
      </p>
      <p className="text-stone-400">{L("رفيق الحفظ — الإصدار 2.2", "Rafiq al-Hifz — version 2.2")} · {ar(Q().ayat.length)} {L("آية", "ayat")}</p>
    </div>
  );
}


function RemindForm() {
  const [t, setT] = useState(reminderTime() ?? "20:00");
  return (
    <div className="space-y-4 rounded-3xl bg-white p-4 ring-1 ring-stone-200/70" data-testid="remind-form">
      <p className="text-sm leading-7 text-stone-600">
        {L(
          "اختر وقتاً، ثم اضغط الزر: يُضاف موعد يومي إلى تقويم هاتفك، فيذكّرك كل يوم بالمراجعة حتى لو كان التطبيق مغلقاً.",
          "Choose a time and tap the button: a daily event is added to your phone's calendar, which reminds you every day even when the app is closed.",
        )}
      </p>
      <input type="time" value={t} onChange={(e) => setT(e.target.value)} className="w-full rounded-2xl bg-stone-50 px-4 py-3 text-center text-2xl font-bold ring-1 ring-stone-200" data-testid="remind-time" />
      <button className="btn-primary w-full" onClick={() => (addReminder(t), toast(L("افتح الملف واختر «إضافة» إلى التقويم", "Open the file and choose «Add» to the calendar")))} data-testid="remind-add">
        <Icon name="clock" className="size-5" />
        {L("أضِف التذكير إلى التقويم", "Add the reminder to the calendar")}
      </button>
      <p className="text-xs leading-6 text-stone-400">{L("لإلغائه: احذف الموعد «رفيق الحفظ» من تطبيق التقويم.", "To stop it: delete the «Rafiq al-Hifz» event in the Calendar app.")}</p>
    </div>
  );
}

function Downloads() {
  const [n, setN] = useState(downloadedCount());
  return (
    <div className="mt-4 rounded-3xl bg-white p-4 text-sm leading-6 text-stone-600 ring-1 ring-stone-200/70" data-testid="downloads">
      <div className="flex items-center justify-between">
        <span className="font-bold text-stone-800">{L(`السور المنزّلة: ${ar(n)}`, `Downloaded suras: ${n}`)}</span>
        <button className="chip" onClick={() => go("#/settings/downloads")}>
          {L("التنزيلات", "Downloads")}
        </button>
      </div>
      {n > 0 && (
        <button
          className="mt-2 text-xs text-rose-600"
          onClick={async () => {
            if (!confirm(L("حذف كل التلاوات المنزّلة من الجهاز؟", "Delete all downloaded recitations?"))) return;
            await clearDownloads();
            setN(0);
          }}
        >
          {L("حذف كل التلاوات", "Delete all recitations")}
        </button>
      )}
    </div>
  );
}

const mb = (n: number) => (n >= 1000 ? L(`${ar((n / 1000).toFixed(1))} غ.ب`, `${(n / 1000).toFixed(1)} GB`) : L(`${ar(Math.round(n))} م.ب`, `${Math.round(n)} MB`));
const fail = () => toast(L("تعذّر التنزيل — تحقّق من الإنترنت", "Download failed — check the internet"));

/** Settings → Downloads: recitations by reciter (whole or sura by sura), tafsirs and translations */
function DownloadsPage() {
  const job = useJob();
  const [tab, setTab] = useState<"r" | "t" | "tr">("r");
  const [open, setOpen] = useState<string | null>(null);
  const [, re] = useState(0);
  const refresh = () => re((x) => x + 1);
  const Bar = ({ k }: { k: string }) =>
    job?.key === k ? (
      <div className="mt-2 flex items-center gap-2">
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-stone-100">
          <div className="h-full rounded-full bg-emerald-600 transition-all" style={{ width: `${(job.done / Math.max(1, job.total)) * 100}%` }} />
        </div>
        <span className="text-xs text-stone-500">{ar(job.done)}/{ar(job.total)}</span>
        <button className="chip text-rose-600" onClick={stopJob} data-testid="dl-stop">
          {L("إيقاف", "Stop")}
        </button>
      </div>
    ) : null;
  const libRow = (e: (typeof LIBRARY)[number]) => {
    const has = libDownloaded(e.id);
    return (
      <div key={e.id} className="rounded-2xl bg-white p-3 ring-1 ring-stone-200/70" data-testid={`dl-lib-${e.id}`}>
        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <div className="font-bold text-stone-800">{e.name}</div>
            <div className="truncate text-xs text-stone-500">{e.by}</div>
          </div>
          <span className="text-xs text-stone-400">{mb(LIB_MB[e.id] ?? 2)}</span>
          {has ? (
            <button
              className="chip text-rose-600"
              onClick={async () => {
                await deleteLib(e.id);
                refresh();
              }}
            >
              <Icon name="trash" className="size-4" />
            </button>
          ) : (
            <button className="chip" disabled={!!job} data-testid="dl-get" onClick={() => downloadLib(e.id).then(refresh, fail)}>
              <Icon name="download" className="size-4" />
            </button>
          )}
        </div>
        {has && <div className="mt-1 text-xs font-bold text-emerald-700">{L("✓ منزّل — يعمل دون إنترنت", "✓ Downloaded — works offline")}</div>}
        <Bar k={"l:" + e.id} />
      </div>
    );
  };
  return (
    <section className="space-y-3" data-testid="downloads-page">
      <div className="grid grid-cols-3 gap-1 rounded-2xl bg-stone-100 p-1 text-sm font-bold">
        {(
          [
            ["r", L("التلاوات", "Recitations")],
            ["t", L("التفاسير", "Tafsirs")],
            ["tr", L("التراجم", "Translations")],
          ] as const
        ).map(([k, t]) => (
          <button key={k} data-testid={`dl-tab-${k}`} onClick={() => setTab(k)} className={`rounded-xl py-2 ${tab === k ? "bg-white text-emerald-800 shadow-sm" : "text-stone-500"}`}>
            {t}
          </button>
        ))}
      </div>
      {tab === "r" &&
        RECITERS.map((r) => {
          const n = suraCount(r.id);
          const isOpen = open === r.id;
          return (
            <div key={r.id} className="rounded-2xl bg-white p-3 ring-1 ring-stone-200/70" data-testid="dl-reciter">
              <button className="flex w-full items-center gap-3 text-start" onClick={() => setOpen(isOpen ? null : r.id)}>
                <div className="grid size-10 place-items-center rounded-full bg-emerald-50 text-emerald-700">
                  <Icon name="headphones" className="size-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="font-bold text-stone-800">{r.name}</div>
                  <div className="text-xs text-stone-500">
                    {n === 114 ? L("✓ المصحف كاملاً على جهازك", "✓ The whole Quran is on your phone") : n ? L(`${ar(n)} سورة منزّلة من ${ar(114)}`, `${n} of 114 suras downloaded`) : L(`المصحف كاملاً نحو ${mb(reciterMB(r.id))}`, `Whole Quran about ${mb(reciterMB(r.id))}`)}
                  </div>
                </div>
                <Icon name="next" className={`size-4 text-stone-400 transition ${isOpen ? "-rotate-90" : ""}`} />
              </button>
              <Bar k={"r:" + r.id} />
              {isOpen && (
                <div className="mt-3">
                  <div className="mb-3 flex gap-2">
                    {n < 114 && (
                      <button className="chip flex flex-1 items-center justify-center gap-1.5 bg-emerald-700 text-white" disabled={!!job} data-testid="dl-all" onClick={() => downloadReciter(r.id).then(refresh, fail)}>
                        <Icon name="download" className="size-4" /> {L("تنزيل المصحف كاملاً", "Download the whole Quran")}
                      </button>
                    )}
                    {n > 0 && (
                      <button
                        className="chip text-rose-600"
                        disabled={!!job}
                        onClick={async () => {
                          if (!confirm(L(`حذف تلاوات ${r.name} من الجهاز؟`, `Delete ${r.name}'s recitations?`))) return;
                          await deleteReciter(r.id);
                          refresh();
                        }}
                      >
                        <Icon name="trash" className="size-4" />
                      </button>
                    )}
                  </div>
                  <div className="mb-1 text-xs text-stone-500">{L("أو اضغط على سورة لتنزيلها وحدها:", "Or tap a sura to download it alone:")}</div>
                  <div className="grid max-h-72 grid-cols-3 gap-1.5 overflow-y-auto">
                    {Array.from({ length: 114 }, (_, i) => {
                      const has = isDownloaded(r.id, i);
                      return (
                        <button
                          key={i}
                          data-testid="dl-sura"
                          disabled={!!job && !has}
                          onClick={async () => {
                            if (has) {
                              await removeSura(r.id, i);
                              bump();
                              refresh();
                            } else downloadReciter(r.id, [i]).then(refresh, fail);
                          }}
                          className={`truncate rounded-xl px-1 py-1.5 text-xs ${has ? "bg-emerald-600 font-bold text-white" : "bg-stone-50 text-stone-700 ring-1 ring-stone-200"}`}
                        >
                          {has ? "✓ " : ""}
                          {suraName(i)}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      {tab === "t" && LIBRARY.filter((e) => e.kind === "t").map(libRow)}
      {tab === "tr" && LIBRARY.filter((e) => e.kind === "tr").map(libRow)}
      <p className="px-2 text-center text-xs leading-6 text-stone-400">
        {L("ما تنزّله يبقى على جهازك ويعمل دون إنترنت. التنزيل يحتاج اتصالاً جيداً (يُفضَّل الواي فاي).", "What you download stays on your phone and works offline. Downloading needs a good connection (Wi-Fi is best).")}
      </p>
    </section>
  );
}
