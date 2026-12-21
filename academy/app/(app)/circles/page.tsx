"use client";
import { useSP } from "@/lib/page";
import Link from "next/link";
import { all } from "@/lib/db";
import { can, requireUser } from "@/lib/auth";
import { CIRCLE_GENDER, CIRCLE_STATUS } from "@/lib/utils";
import { Empty, Flash, PageHeader, StatusBadge } from "@/components/ui";
import { I } from "@/components/icons";
import { ExcelBar } from "@/components/ExcelTools";
import CircleForm from "./CircleForm";
import { createCircle } from "./actions";

type C = { id: number; name: string; program: string | null; level: string | null; gender: string; days: string | null; time: string | null; capacity: number | null; status: string; students: number; teachers: string | null };

export default function Circles() {
  const sp = useSP() as { ok?: string; program?: string };
  const user = requireUser("circles");
  const mine = user.role === "teacher";
  const rows = all<C>(
    `SELECT c.*, p.name AS program,
            (SELECT COUNT(*) FROM students s WHERE s.circle_id = c.id AND s.status IN ('active','trial')) AS students,
            (SELECT group_concat(CASE t.gender WHEN 'female' THEN 'المعلمة ' ELSE 'الأستاذ ' END || t.name, '،') FROM circle_teachers ct JOIN teachers t ON t.id = ct.teacher_id WHERE ct.circle_id = c.id) AS teachers
       FROM circles c LEFT JOIN programs p ON p.id = c.program_id
      ${mine ? "WHERE c.id IN (SELECT circle_id FROM circle_teachers WHERE teacher_id = ?)" : ""}
      ORDER BY c.status, p.name IS NULL, p.name, c.level, c.name`, ...(mine ? [user.teacher_id ?? -1] : []));
  const programs = all<{ id: number; name: string }>("SELECT id, name FROM programs WHERE active = 1 ORDER BY name");
  const teachers = all<{ id: number; name: string; gender: string; status: string }>("SELECT id, name, gender, status FROM teachers ORDER BY status, name");
  const editable = can(user, "circles_edit");
  // group: program -> level
  const groups = new Map<string, Map<string, C[]>>();
  for (const r of rows) {
    const g = r.program ?? "بدون برنامج";
    const l = r.level ?? "";
    if (!groups.has(g)) groups.set(g, new Map());
    const m = groups.get(g)!;
    if (!m.has(l)) m.set(l, []);
    m.get(l)!.push(r);
  }
  const active = rows.filter((r) => r.status === "active");
  return (
    <div>
      <PageHeader title="الحلقات" subtitle={`${active.length} حلقة فعّالة · ${active.reduce((a, r) => a + r.students, 0)} طالب`}
        actions={editable ? <ExcelBar ids={["circles"]} /> : undefined} />
      <Flash msg={sp.ok} />
      {editable && (
        <details className="card mb-6 group">
          <summary className="flex cursor-pointer list-none items-center gap-2 px-5 py-4 font-bold text-brand-800">{I.plus} إضافة حلقة</summary>
          <div className="border-t border-stone-100 p-5"><CircleForm action={createCircle} programs={programs} teachers={teachers} /></div>
        </details>
      )}
      {rows.length === 0 ? <div className="card"><Empty>{mine ? "لست مضافاً إلى أي حلقة بعد" : "لم تُضف أي حلقة بعد. أضف عدة حلقات للمستوى نفسه، ولكل حلقة معلم أو أكثر."}</Empty></div> : (
        <div className="space-y-8">
          {[...groups].map(([program, levels]) => (
            <section key={program}>
              <h2 className="mb-3 font-display text-lg font-bold text-brand-900">{program}</h2>
              <div className="space-y-5">
                {[...levels].map(([level, list]) => (
                  <div key={level}>
                    {level && <h3 className="mb-2 text-sm font-semibold text-stone-500">المستوى: {level} <span className="text-stone-400">({list.length} حلقة)</span></h3>}
                    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                      {list.map((c) => (
                        <Link key={c.id} href={`/circles/view?id=${c.id}`} className="card card-pad block transition hover:shadow-md" data-circle-card>
                          <div className="flex items-start justify-between gap-2">
                            <span className="font-bold text-brand-800">{c.name}</span>
                            <StatusBadge map={CIRCLE_STATUS} value={c.status} />
                          </div>
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {c.teachers ? c.teachers.split("،").map((t) => <span key={t} className="rounded-full bg-brand-50 px-2 py-0.5 text-xs text-brand-800">{t}</span>)
                              : <span className="text-xs text-amber-700">بدون معلم</span>}
                          </div>
                          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-stone-500">
                            <span>👥 {c.students}{c.capacity ? ` / ${c.capacity}` : ""} طالب</span>
                            <span>{CIRCLE_GENDER[c.gender] ?? ""}</span>
                            {(c.days || c.time) && <span>🕒 {[c.days, c.time].filter(Boolean).join(" · ")}</span>}
                          </div>
                          {c.capacity ? <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-stone-100"><div className={`h-full ${c.students >= c.capacity ? "bg-red-400" : "bg-brand-500"}`} style={{ width: `${Math.min(100, (c.students / c.capacity) * 100)}%` }} /></div> : null}
                        </Link>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
