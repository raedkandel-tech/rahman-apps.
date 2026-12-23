// Keeping the user's data safe (backup reminder), a daily reminder in the phone's calendar,
// the first-open guide, and the first download of the listening engine.
import { useState } from "react";
import { ENGINE, canRunModel, modelDownloaded, prepareEngine, useModelState } from "./asr/engine";
import { L, PCT } from "./i18n";
import { ar } from "./quran";
import { exportBackup, useStore } from "./store";
import { Icon, toast } from "./ui";

const get = (k: string) => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
const set = (k: string, v: string) => {
  try {
    localStorage.setItem(k, v);
  } catch {
    /* private mode */
  }
};
const DAY = 86400000;

/** ask the browser not to clear the app's data when space runs low */
export function keepData() {
  navigator.storage?.persist?.().catch(() => {});
}

/** save a backup file: on a phone the share sheet offers «Save to Files» (iCloud Drive / Google Drive) */
export async function saveBackup() {
  const name = `rafiq-alhifz-${new Date().toISOString().slice(0, 10)}.json`;
  const file = new File([exportBackup()], name, { type: "application/json" });
  const done = () => {
    set("rafiq:lastBackup", String(Date.now()));
    toast(L("حُفظت النسخة الاحتياطية", "Backup saved"));
  };
  try {
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], title: name });
      return done();
    }
  } catch (e) {
    if ((e as Error).name === "AbortError") return;
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(file);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  done();
}

/** on the home screen: a reminder to save a backup once a week, when there is something to lose */
export function BackupCard() {
  const has = useStore((s) => s.sessions.length >= 3 || Object.values(s.pages).some((p) => p.mem));
  const [, force] = useState(0);
  if (!has) return null;
  const now = Date.now();
  let first = +(get("rafiq:dataSince") || 0);
  if (!first) set("rafiq:dataSince", String((first = now)));
  const last = Math.max(+(get("rafiq:lastBackup") || 0), first);
  const snooze = +(get("rafiq:backupSnooze") || 0);
  if (now - last < 7 * DAY || now < snooze) return null;
  return (
    <div className="card flex items-center gap-3 p-4 ring-1 ring-gold-200" data-testid="backup-card">
      <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-gold-50 text-gold-600">
        <Icon name="share" className="size-5" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="font-bold text-stone-800">{L("احفظ نسخة من حفظك", "Back up your progress")}</div>
        <div className="text-xs leading-5 text-stone-500">{L("تقدّمك محفوظ على هذا الجهاز فقط. احفظ نسخة في «الملفات» أو iCloud حتى لا يضيع.", "Your progress is only on this device. Save a copy to Files or iCloud so it is never lost.")}</div>
        <div className="mt-2 flex gap-2">
          <button className="chip bg-brand-700 text-white ring-brand-700" onClick={() => saveBackup().then(() => force((n) => n + 1))} data-testid="backup-now">
            {L("احفظ الآن", "Save now")}
          </button>
          <button className="chip bg-white text-stone-500 ring-stone-200" onClick={() => (set("rafiq:backupSnooze", String(now + 3 * DAY)), force((n) => n + 1))}>
            {L("لاحقاً", "Later")}
          </button>
        </div>
      </div>
    </div>
  );
}

/** a daily event in the phone's calendar, which reminds at the chosen time (no server needed) */
export function addReminder(time: string) {
  const [h, m] = time.split(":").map(Number);
  const d = new Date();
  d.setHours(h, m, 0, 0);
  if (d.getTime() < Date.now()) d.setDate(d.getDate() + 1);
  const p = (n: number) => String(n).padStart(2, "0");
  const local = (x: Date) => `${x.getFullYear()}${p(x.getMonth() + 1)}${p(x.getDate())}T${p(x.getHours())}${p(x.getMinutes())}00`;
  const end = new Date(d.getTime() + 15 * 60000);
  const url = location.href.split("#")[0];
  const ics = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Rafiq al-Hifz//EN",
    "BEGIN:VEVENT",
    `UID:rafiq-daily-${Date.now()}@rafiq`,
    `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, "").slice(0, 15)}Z`,
    `DTSTART:${local(d)}`,
    `DTEND:${local(end)}`,
    "RRULE:FREQ=DAILY",
    `SUMMARY:${L("رفيق الحفظ — وِرد المراجعة والحفظ", "Rafiq al-Hifz — daily review")}`,
    `DESCRIPTION:${L("حان وقت مراجعة حفظك", "Time to review your memorization")} ${url}`,
    `URL:${url}`,
    "BEGIN:VALARM",
    "TRIGGER:PT0M",
    "ACTION:DISPLAY",
    `DESCRIPTION:${L("رفيق الحفظ", "Rafiq al-Hifz")}`,
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([ics], { type: "text/calendar" }));
  a.download = "rafiq-reminder.ics";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  set("rafiq:reminder", time);
}
export const reminderTime = () => get("rafiq:reminder");

/** the first time the app opens: three short screens */
const SLIDES = () => [
  {
    icon: "mic",
    t: L("سمِّع والتطبيق يسمعك", "Recite — the app listens"),
    d: L("اقرأ غيباً والتطبيق يتابعك كلمة كلمة على جهازك، وينبّهك عند الخطأ أو الكلمة المتروكة.", "Recite from memory; the app follows you word by word on your device and tells you of mistakes and missed words."),
  },
  {
    icon: "book",
    t: L("المصحف", "The mushaf"),
    d: L("المس الصفحة لإظهار الأدوات. اضغط مطوّلاً على أي آية للتفسير والاستماع والنسخ والتسميع. السهم الأيمن للصفحة السابقة والأيسر للتالية.", "Tap the page to show the tools. Press and hold any ayah for tafsir, listening, copying and reciting. Right arrow = previous page, left arrow = next."),
  },
  {
    icon: "target",
    t: L("كل يوم", "Every day"),
    d: L("في الصفحة الرئيسية مهام اليوم: مراجعة ما حفظت، وحفظ جديد، وورد القراءة. علّم ما تحفظه من «حفظي» ليدخل في المراجعة.", "The home screen shows today's tasks: review, new memorization and daily reading. Mark what you know in «My hifz» so it joins the review."),
  },
];
export function Onboarding() {
  const [i, setI] = useState(0);
  const [open, setOpen] = useState(() => !get("rafiq:onboarded"));
  if (!open) return null;
  const s = SLIDES();
  const close = () => (set("rafiq:onboarded", "1"), setOpen(false));
  const x = s[i];
  return (
    <div className="fixed inset-0 z-[60] flex flex-col bg-[var(--page-bg)] px-6 pt-[max(env(safe-area-inset-top),24px)] pb-[max(env(safe-area-inset-bottom),24px)]" data-testid="onboarding">
      <button className="self-end text-sm font-bold text-stone-500" onClick={close}>
        {L("تخطٍّ", "Skip")}
      </button>
      <div className="flex flex-1 flex-col items-center justify-center text-center">
        <span className="pattern-bg mb-6 grid size-24 place-items-center rounded-[2rem] text-gold-300 shadow-lg">
          <Icon name={x.icon} className="size-11" />
        </span>
        <h2 className="mb-3 text-2xl font-bold text-brand-900">{x.t}</h2>
        <p className="max-w-sm text-base leading-8 text-stone-600">{x.d}</p>
      </div>
      <div className="mb-5 flex justify-center gap-2">
        {s.map((_, k) => (
          <span key={k} className={`h-2 rounded-full transition-all ${k === i ? "w-6 bg-brand-700" : "w-2 bg-stone-300"}`} />
        ))}
      </div>
      <button className="btn-primary w-full text-lg" onClick={() => (i < s.length - 1 ? setI(i + 1) : close())} data-testid="onboarding-next">
        {i < s.length - 1 ? L("التالي", "Next") : L("ابدأ", "Start")}
      </button>
    </div>
  );
}

/** on the home screen, only during the very first download of the listening engine */
export function EngineBanner() {
  const ms = useModelState();
  if (!canRunModel() || modelDownloaded(ENGINE) || ms.status === "ready" || ms.status === "none") return null;
  const pct = ms.total ? Math.round((ms.loaded / ms.total) * 100) : 0;
  if (ms.status === "error")
    return (
      <div className="card flex items-center gap-3 p-4 text-sm ring-1 ring-rose-200" data-testid="engine-banner">
        <div className="min-w-0 flex-1 text-stone-700">{L("لم يكتمل تنزيل محرّك الاستماع (يحتاج إنترنت مرة واحدة فقط).", "The listening engine did not finish downloading (needs internet once).")}</div>
        <button className="chip bg-brand-700 text-white ring-brand-700" onClick={prepareEngine}>
          {L("أعد المحاولة", "Retry")}
        </button>
      </div>
    );
  return (
    <div className="card p-4 text-sm" data-testid="engine-banner">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="font-bold text-brand-900">{L("تجهيز الاستماع لأول مرة", "Preparing listening (first time)")}</span>
        <span className="font-bold text-brand-700">
          {ar(pct)}
          {PCT}
        </span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-stone-100">
        <div className="h-full rounded-full bg-brand-600 transition-all" style={{ width: `${pct}%` }} />
      </div>
      <p className="mt-2 text-xs leading-5 text-stone-500">
        {ms.total
          ? L(`يُنزَّل مرة واحدة فقط (${ar(Math.round(ms.loaded / 1048576))} من ${ar(Math.round(ms.total / 1048576))} م.ب)، ثم يعمل دون إنترنت. يمكنك استعمال التطبيق الآن.`, `Downloads once only (${Math.round(ms.loaded / 1048576)} of ${Math.round(ms.total / 1048576)} MB), then works offline. You can use the app meanwhile.`)
          : L("يُنزَّل مرة واحدة فقط (نحو 64 م.ب)، ثم يعمل دون إنترنت.", "Downloads once only (about 64 MB), then works offline.")}
      </p>
    </div>
  );
}
