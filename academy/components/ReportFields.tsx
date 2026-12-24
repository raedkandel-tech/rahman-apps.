"use client";
import { useState } from "react";
import { RangePicker } from "./RangePicker";
import { suggestNext } from "@/lib/progress";
import { rangeLabel } from "@/lib/suras";

/** Student + new memorization + revision: choosing the student fills in what he will most likely recite. */
export function ReportFields({ students, initial }: { students: { id: number; name: string }[]; initial?: string }) {
  const [sid, setSid] = useState(initial ?? "");
  const sug = sid ? suggestNext(Number(sid)) : { mem: null, rev: null };
  return (
    <>
      <label className="block sm:col-span-2 lg:col-span-4">
        <span className="label">الطالب *</span>
        <select name="student_id" required value={sid} onChange={(e) => setSid(e.target.value)} className="input" data-testid="report-student">
          <option value="">— اختر —</option>{students.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        {sug.mem && <span className="mt-1 block text-xs text-brand-700" data-testid="report-suggest">✨ ملأنا الحفظ تلقائياً بعد آخر حفظ ({rangeLabel(sug.rev!.sura, sug.rev!.from, sug.rev!.to)}). عدّله إن لزم.</span>}
      </label>
      {/* key: a new student starts again from his own suggestion */}
      <div className="sm:col-span-2"><RangePicker key={`m${sid}`} prefix="mem" label="الحفظ الجديد" init={sug.mem} hint={sug.mem ? "مقترح" : undefined} /></div>
      <div className="sm:col-span-2"><RangePicker key={`r${sid}`} prefix="rev" label="المراجعة" init={sug.rev} hint={sug.rev ? "مراجعة آخر حفظ" : undefined} /></div>
    </>
  );
}
