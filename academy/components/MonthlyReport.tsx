import Logo from "./Logo";
import type { MonthReport } from "@/lib/report";
import { ATTENDANCE, dateLabel, EXAM_STATUS, INVOICE_STATUS, monthLabel } from "@/lib/utils";

const Box = ({ label, value, tone = "text-brand-800" }: { label: string; value: React.ReactNode; tone?: string }) => (
  <div className="rounded-xl border border-stone-200 p-3 text-center"><p className="text-[11px] text-stone-500">{label}</p><p className={`text-xl font-bold tabular-nums ${tone}`}>{value}</p></div>
);

/** The monthly report sheet (printed to PDF, and shown on the parents' link). */
export function MonthlyReport({ r }: { r: MonthReport }) {
  return (
    <article className="print-area card mx-auto max-w-3xl p-6 sm:p-10" data-testid="month-report">
      <div className="flex items-start justify-between gap-4 border-b-2 border-brand-800 pb-4">
        <div className="flex items-center gap-3">
          <Logo size={52} />
          <div>
            <p className="font-display text-xl font-bold text-brand-900">{r.academy.name}</p>
            <p className="text-xs text-stone-500">{r.academy.slogan}</p>
          </div>
        </div>
        <div className="text-left">
          <p className="text-xl font-bold text-gold-600">التقرير الشهري</p>
          <p className="text-sm text-stone-600">{monthLabel(r.month)}</p>
        </div>
      </div>

      <div className="mt-5 grid gap-2 text-sm sm:grid-cols-2">
        <p><span className="text-stone-500">الطالب/ة: </span><b className="text-lg">{r.student.name}</b></p>
        {r.student.teacher && <p><span className="text-stone-500">المعلم/ة: </span>{r.student.teacher}</p>}
        {r.student.program && <p><span className="text-stone-500">البرنامج: </span>{r.student.program}</p>}
        {r.student.circle && <p><span className="text-stone-500">الحلقة: </span>{r.student.circle}</p>}
        {r.student.schedule && <p className="sm:col-span-2"><span className="text-stone-500">الموعد: </span>{r.student.schedule}{r.student.localTime && <span className="text-sky-700"> = {r.student.localTime}</span>}</p>}
        {r.student.progress && <p className="sm:col-span-2"><span className="text-stone-500">التقدم الحالي: </span>{r.student.progress}</p>}
      </div>

      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Box label="حصص حضرها" value={r.att.present} />
        <Box label="غياب" value={r.att.absent + (r.att.excused ? ` + ${r.att.excused} بعذر` : "")} tone={r.att.absent ? "text-red-600" : "text-stone-700"} />
        <Box label="الحفظ الجديد (آية)" value={r.mem.ayat} tone="text-gold-600" />
        <Box label="المراجعة (آية)" value={r.mem.rev} tone="text-sky-700" />
      </div>
      <p className="mt-2 text-xs text-stone-500">
        {r.att.rate != null && <>نسبة الحضور {r.att.rate}% · </>}مجموع الحفظ المسجّل حتى الآن: {r.mem.total} آية
        {r.ratings.length > 0 && <> · التقييم: {r.ratings.map((x) => `${x.rating} (${x.n})`).join("، ")}</>}
      </p>

      <h3 className="mt-6 mb-2 font-bold text-brand-900">الحصص</h3>
      {r.sessions.length === 0 ? <p className="text-sm text-stone-500">لا توجد حصص مسجّلة في هذا الشهر.</p> : (
        <div className="-mx-1 overflow-x-auto"><table className="w-full text-xs sm:text-sm [&_td]:px-2 [&_th]:px-2 sm:[&_td]:px-3 sm:[&_th]:px-3">
          <thead><tr className="bg-brand-800 text-white"><th className="rounded-r-lg px-3 py-2 text-right">التاريخ</th><th className="px-3 py-2 text-right">الحضور</th><th className="px-3 py-2 text-right">الحفظ</th><th className="px-3 py-2 text-right">المراجعة</th><th className="rounded-l-lg px-3 py-2 text-right">التقييم</th></tr></thead>
          <tbody>{r.sessions.map((x, i) => (
            <tr key={i} className="border-b border-stone-100 align-top">
              <td className="whitespace-nowrap px-3 py-2">{dateLabel(x.date)}</td>
              <td className="px-3 py-2">{ATTENDANCE[x.attendance]?.label ?? x.attendance}</td>
              <td className="px-3 py-2">{x.mem ?? "—"}</td>
              <td className="px-3 py-2">{x.rev ?? "—"}</td>
              <td className="px-3 py-2">{x.rating ?? "—"}{(x.homework || x.notes) && <div className="text-xs text-stone-500">{[x.homework && `الواجب: ${x.homework}`, x.notes].filter(Boolean).join(" · ")}</div>}</td>
            </tr>))}</tbody>
        </table></div>
      )}

      {r.exams.length > 0 && (
        <>
          <h3 className="mt-6 mb-2 font-bold text-brand-900">الاختبارات</h3>
          <ul className="space-y-1 text-sm">{r.exams.map((e, i) => (
            <li key={i}>{dateLabel(e.date)} — {e.title}: {EXAM_STATUS[e.status]?.label ?? e.status}{e.grade ? ` · ${e.grade}` : ""}{e.score != null ? ` · ${e.score}%` : ""}</li>
          ))}</ul>
        </>
      )}

      {r.fees && r.fees.length > 0 && (
        <>
          <h3 className="mt-6 mb-2 font-bold text-brand-900">الرسوم</h3>
          <ul className="space-y-1 text-sm">{r.fees.map((f, i) => (
            <li key={i}>{monthLabel(f.period)}: {f.amount} — {INVOICE_STATUS[f.status]?.label ?? f.status}{f.status !== "paid" ? ` (المتبقي ${f.balance})` : ""}</li>
          ))}</ul>
        </>
      )}

      <p className="mt-8 border-t border-stone-200 pt-3 text-center text-xs text-stone-400">صدر بتاريخ {dateLabel(r.made)} — {r.academy.name}{r.academy.phone ? ` · ${r.academy.phone}` : ""}</p>
    </article>
  );
}
