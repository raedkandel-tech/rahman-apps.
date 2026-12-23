import { monthLabel } from "@/lib/utils";
import { suraName } from "@/lib/suras";
import type { StudentProgress } from "@/lib/progress";

/** Memorization progress of one student: totals, last months, suras. */
export function ProgressCard({ p }: { p: StudentProgress }) {
  const max = Math.max(1, ...p.months.map((m) => Math.max(m.mem, m.rev)));
  return (
    <div className="p-5" data-testid="progress">
      <div className="grid grid-cols-3 gap-3 text-center">
        <div className="rounded-xl bg-brand-50 p-3"><p className="text-xs text-stone-500">مجموع الحفظ المسجّل</p><p className="text-2xl font-bold text-brand-800 tabular-nums" data-testid="mem-total">{p.total}</p><p className="text-[11px] text-stone-500">آية</p></div>
        <div className="rounded-xl bg-gold-50 p-3"><p className="text-xs text-stone-500">حفظ هذا الشهر</p><p className="text-2xl font-bold text-gold-600 tabular-nums">{p.month}</p><p className="text-[11px] text-stone-500">آية</p></div>
        <div className="rounded-xl bg-sky-50 p-3"><p className="text-xs text-stone-500">مجموع المراجعة</p><p className="text-2xl font-bold text-sky-700 tabular-nums">{p.reviewed}</p><p className="text-[11px] text-stone-500">آية</p></div>
      </div>
      <div className="mt-5 flex h-32 items-end gap-3">
        {p.months.map((m) => (
          <div key={m.m} className="flex flex-1 flex-col items-center gap-1.5">
            <span className="text-[11px] font-semibold tabular-nums text-brand-700">{m.mem || ""}</span>
            <div className="flex h-24 w-full items-end justify-center gap-1">
              <div className="w-1/2 max-w-6 rounded-t-md bg-brand-600" style={{ height: `${(m.mem / max) * 100}%`, minHeight: m.mem ? 3 : 0 }} title={`حفظ ${m.mem}`} />
              <div className="w-1/2 max-w-6 rounded-t-md bg-sky-300" style={{ height: `${(m.rev / max) * 100}%`, minHeight: m.rev ? 3 : 0 }} title={`مراجعة ${m.rev}`} />
            </div>
            <span className="text-[11px] whitespace-nowrap text-stone-500">{monthLabel(m.m).replace(/ \d{4}$/, "")}</span>
          </div>
        ))}
      </div>
      <div className="mt-2 flex gap-4 text-xs text-stone-500">
        <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm bg-brand-600" /> حفظ</span>
        <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm bg-sky-300" /> مراجعة</span>
      </div>
      {p.suras.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-1.5">
          {p.suras.slice(0, 20).map((x) => <span key={x.sura} className="rounded-full bg-stone-100 px-2.5 py-1 text-xs">{suraName(x.sura)} <b className="text-brand-700">{x.ayat}</b></span>)}
        </div>
      )}
      {p.total === 0 && <p className="mt-3 text-xs text-stone-500">يظهر التقدم عندما يختار المعلم السورة والآيات في تقرير الحصة.</p>}
    </div>
  );
}
