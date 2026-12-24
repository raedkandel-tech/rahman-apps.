"use client";
import Link from "next/link";
import { can, requireUser } from "@/lib/auth";
import { getSettings } from "@/lib/db";
import { alerts } from "@/lib/alerts";
import { absentToday, examsSoon, myStudentsToday, todayCircles, todayName, unpaid } from "@/lib/today";
import { ATTENDANCE, dateLabel, moneyC, today, waLink } from "@/lib/utils";
import { Empty, PageHeader, Section } from "@/components/ui";
import { cloudSpace, movedAway } from "@/lib/cloudStore";

const tone = { red: "border-red-200 bg-red-50 text-red-800", amber: "border-amber-200 bg-amber-50 text-amber-900", blue: "border-sky-200 bg-sky-50 text-sky-900" } as const;

/** One page with what needs attention today. */
export default function Today() {
  const user = requireUser("dashboard");
  const s = getSettings();
  const teacher = user.role === "teacher" && user.teacher_id ? user.teacher_id : null;
  const finance = can(user, "finance");
  const circles = todayCircles(teacher);
  const todays = circles.filter((c) => c.meets === true);
  const unknown = circles.filter((c) => c.meets === null);
  const shown = todays.length ? todays : unknown;
  const exams = examsSoon(teacher);
  const title = `اليوم — ${todayName()} ${dateLabel(today())}`;

  if (teacher) {
    const mine = myStudentsToday(teacher);
    const left = mine.filter((x) => !x.reported).length;
    return (
      <div className="space-y-6" data-testid="today-teacher">
        <PageHeader title={title} subtitle={left ? `بقي ${left} طالب/ة بلا تقرير اليوم` : mine.length ? "كتبت تقارير كل طلابك اليوم ✓" : undefined}
          actions={<Link href="/reports?new=1" className="btn-primary">اكتب تقريراً</Link>} />
        {shown.length > 0 && (
          <div className="flex flex-wrap gap-2">{shown.map((c) => (
            <span key={c.id} className="rounded-full bg-brand-50 px-3 py-1 text-sm text-brand-800">🕒 {c.name}{c.time ? ` · ${c.time}` : ""}</span>
          ))}</div>
        )}
        <Section title="طلابي">
          {mine.length === 0 ? <Empty>لا يوجد طلاب في حلقاتك</Empty> : (
            <ul className="divide-y divide-stone-100">{mine.map((x) => (
              <li key={x.id} className="flex items-center justify-between gap-3 px-4 py-3">
                <div className="min-w-0">
                  <Link href={`/students/view?id=${x.id}`} className="font-semibold text-brand-900">{x.name}</Link>
                  <div className="truncate text-xs text-stone-500">{[x.circle, x.last_mem && `آخر حفظ: ${x.last_mem}`].filter(Boolean).join(" · ")}</div>
                </div>
                {x.reported ? <span className="shrink-0 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">تم ✓</span>
                  : <Link href={`/reports?new=1&student=${x.id}`} className="btn-primary btn-sm shrink-0" data-testid={`write-${x.id}`}>تقرير</Link>}
              </li>
            ))}</ul>
          )}
        </Section>
        {exams.length > 0 && (
          <Section title="اختبارات هذا الأسبوع">
            <ul className="divide-y divide-stone-100 text-sm">{exams.map((e) => <li key={e.id} className="px-4 py-2">{dateLabel(e.date)}{e.time ? ` ${e.time}` : ""} — {e.name}: {e.title}</li>)}</ul>
          </Section>
        )}
      </div>
    );
  }

  const absent = absentToday();
  const debts = finance ? unpaid() : [];
  const al = alerts({ teacherId: null, finance });
  return (
    <div className="space-y-6" data-testid="today-manager">
      <PageHeader title={title} subtitle={s.academy_name} />
      {movedAway() && !cloudSpace() && (
        <Link href="/settings" className="block rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">انتقلت بيانات الأكاديمية إلى الخادم. اضغط هنا وادخل بحسابك لتنزيلها على هذا الجهاز.</Link>
      )}
      <div className="grid gap-6 lg:grid-cols-2">
        <Section title={todays.length ? "حلقات اليوم" : "الحلقات"}>
          {shown.length === 0 ? <Empty>{circles.length ? "لا حلقات مسجّلة لهذا اليوم" : "لا توجد حلقات"}</Empty> : (
            <ul className="divide-y divide-stone-100 text-sm">{shown.map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-2 px-4 py-3">
                <div><Link href={`/circles`} className="font-semibold text-brand-900">{c.name}</Link>
                  <div className="text-xs text-stone-500">{[c.time, c.teachers].filter(Boolean).join(" · ")}</div></div>
                <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${c.students && c.reported >= c.students ? "bg-emerald-50 text-emerald-700" : "bg-stone-100 text-stone-600"}`}>تقارير {c.reported}/{c.students}</span>
              </li>))}</ul>
          )}
        </Section>
        <Section title={`غياب اليوم (${absent.length})`}>
          {absent.length === 0 ? <Empty>لا غياب مسجّل اليوم</Empty> : (
            <ul className="divide-y divide-stone-100 text-sm" data-testid="today-absent">{absent.map((a) => {
              const wa = waLink(a.phone, `السلام عليكم، نفيدكم بغياب الطالب/ة ${a.name} عن حصة اليوم في ${s.academy_name}. نرجو إعلامنا بالسبب، وجزاكم الله خيراً.`);
              return (
                <li key={a.id} className="flex items-center justify-between gap-2 px-4 py-2.5">
                  <div><Link href={`/students/view?id=${a.id}`} className="font-semibold">{a.name}</Link><div className="text-xs text-stone-500">{ATTENDANCE[a.attendance]?.label}{a.teacher ? ` · ${a.teacher}` : ""}</div></div>
                  {wa && <a href={wa} target="_blank" rel="noreferrer" className="btn-ghost btn-sm text-emerald-700">واتساب</a>}
                </li>);
            })}</ul>
          )}
        </Section>
        {finance && (
          <Section title={`لم يدفعوا (${debts.length})`} actions={<Link href="/messages" className="link text-sm">رسائل التذكير</Link>}>
            {debts.length === 0 ? <Empty>لا فواتير متأخرة 🎉</Empty> : (
              <ul className="divide-y divide-stone-100 text-sm" data-testid="today-unpaid">{debts.map((d) => (
                <li key={d.id} className="flex items-center justify-between gap-2 px-4 py-2.5">
                  <div><Link href={`/invoices/view?id=${d.id}`} className="font-semibold">{d.name}</Link><div className="text-xs text-stone-500">مستحقة منذ {dateLabel(d.due_date)}</div></div>
                  <b className="text-red-700">{moneyC(d.due, d.currency)}</b>
                </li>))}</ul>
            )}
          </Section>
        )}
        <Section title="اختبارات هذا الأسبوع">
          {exams.length === 0 ? <Empty>لا اختبارات قريبة</Empty> : (
            <ul className="divide-y divide-stone-100 text-sm">{exams.map((e) => <li key={e.id} className="px-4 py-2.5">{dateLabel(e.date)}{e.time ? ` ${e.time}` : ""} — <b>{e.name}</b>: {e.title}</li>)}</ul>
          )}
        </Section>
      </div>
      {al.length > 0 && (
        <Section title="تنبيهات">
          <div className="grid gap-2 p-4 sm:grid-cols-2">{al.map((a) => <Link key={a.key} href={a.href} className={`rounded-xl border px-3 py-2 text-sm ${tone[a.tone]}`}>{a.text}</Link>)}</div>
        </Section>
      )}
    </div>
  );
}
