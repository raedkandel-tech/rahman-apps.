"use client";
import { useSP } from "@/lib/page";
import { all, getSettings } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { INVOICE_SELECT, type InvoiceRow } from "@/lib/finance";
import { curOf, fillTemplate, moneyMulti, monthLabel, thisMonth, waLink, zeroTotals, type Totals } from "@/lib/utils";
import { Empty, PageHeader, Section } from "@/components/ui";
import { AutoSubmitSelect } from "@/components/client";
import { I } from "@/components/icons";

const TEMPLATES: Record<string, string> = {
  reminder: "", // filled from settings
  general: "السلام عليكم ورحمة الله وبركاته، {الطالب}\n",
  holiday: "السلام عليكم، نحيطكم علماً بأن الحصص ستتوقف بمناسبة الإجازة وتُستأنف بإذن الله في موعدها. كل عام وأنتم بخير — {الأكاديمية}",
  congrats: "السلام عليكم، نبارك لـ {الطالب} اجتيازه الاختبار بنجاح، نسأل الله أن يجعله من أهل القرآن 🎉 — {الأكاديمية}",
};
const TEMPLATE_LABELS: Record<string, string> = { reminder: "تذكير بالدفع 💳", general: "رسالة عامة", holiday: "إشعار إجازة 🌙", congrats: "تهنئة بالاجتياز 🎉" };

export default function Messages() {
  const searchParams = useSP() as Record<string, string | undefined>;
  requireUser("messages");
  const sp = searchParams;
  const s = getSettings();
  const audience = sp.audience ?? "debtors";
  const tplKey = sp.tpl ?? (audience === "debtors" ? "reminder" : "general");
  const tpl = sp.text ?? (tplKey === "reminder" ? s.wa_reminder : TEMPLATES[tplKey] ?? "");

  type R = { id: number; name: string; phone: string | null; vars: Record<string, string> };
  let recipients: R[] = [];
  if (audience === "debtors") {
    const inv = all<InvoiceRow>(`${INVOICE_SELECT} WHERE i.status IN ('unpaid','partial') ORDER BY s.name`);
    const by = new Map<number, R & { total: Totals; months: string[] }>();
    for (const i of inv) {
      const r = by.get(i.student_id) ?? { id: i.student_id, name: i.student_name, phone: i.student_phone, vars: {}, total: zeroTotals(), months: [] };
      r.total[curOf(i.currency)] += i.balance; r.months.push(monthLabel(i.period)); by.set(i.student_id, r);
    }
    recipients = [...by.values()].map((r) => ({ ...r, vars: { الطالب: r.name, المبلغ: moneyMulti(r.total), الشهر: r.months.join(" و "), الأكاديمية: s.academy_name } }));
  } else if (audience.startsWith("teacher")) {
    recipients = all<{ id: number; name: string; phone: string | null }>("SELECT id, name, phone FROM teachers WHERE status='active' ORDER BY name")
      .map((t) => ({ ...t, vars: { الطالب: t.name, الأكاديمية: s.academy_name, الشهر: monthLabel(thisMonth()), المبلغ: "" } }));
  } else {
    const where = audience === "all" ? "status IN ('active','trial')" : audience === "trial" ? "status = 'trial'" : "status = 'paused'";
    recipients = all<{ id: number; name: string; phone: string | null }>(`SELECT id, name, phone FROM students WHERE ${where} ORDER BY name`)
      .map((t) => ({ ...t, vars: { الطالب: t.name, الأكاديمية: s.academy_name, الشهر: monthLabel(thisMonth()), المبلغ: "" } }));
  }
  const withPhone = recipients.filter((r) => waLink(r.phone));

  return (
    <div>
      <PageHeader title="رسائل واتساب" subtitle="جهّز رسالة لمجموعة، ثم أرسلها لكل شخص بضغطة — تُفتح المحادثة في واتساب جاهزة" />
      <div className="grid gap-6 lg:grid-cols-5">
        <form className="card card-pad space-y-4 self-start lg:col-span-2">
          <div><label className="label">المستلمون</label>
            <AutoSubmitSelect name="audience" defaultValue={audience} className="input">
              <option value="debtors">المتأخرون في الدفع</option><option value="all">كل الطلاب النشطين</option>
              <option value="trial">الطلاب التجريبيون</option><option value="paused">الطلاب المتوقفون</option><option value="teachers">المعلمون</option>
            </AutoSubmitSelect></div>
          <div><label className="label">قالب جاهز</label>
            <AutoSubmitSelect name="tpl" defaultValue={tplKey} className="input">{Object.entries(TEMPLATE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</AutoSubmitSelect></div>
          <div><label className="label">نص الرسالة</label>
            <textarea name="text" rows={7} defaultValue={tpl} className="input leading-relaxed" />
            <p className="mt-1 text-xs text-stone-500">متغيرات: {"{الطالب}"} {"{المبلغ}"} {"{الشهر}"} {"{الأكاديمية}"}</p></div>
          <button className="btn-primary w-full">تحديث المعاينة</button>
          {s.whatsapp_group && <a href={s.whatsapp_group} target="_blank" className="btn-ghost w-full text-emerald-700">{I.whatsapp} فتح مجموعة واتساب</a>}
        </form>
        <Section title={`المستلمون (${withPhone.length} لديهم رقم من ${recipients.length})`} className="lg:col-span-3">
          {recipients.length === 0 ? <Empty>لا يوجد مستلمون</Empty> : (
            <ul className="max-h-[70vh] divide-y divide-stone-100 overflow-y-auto">{recipients.map((r) => {
              const text = fillTemplate(tpl, r.vars);
              const link = waLink(r.phone, text);
              return (
                <li key={r.id} className="flex items-start justify-between gap-3 px-5 py-3">
                  <div className="min-w-0"><p className="font-semibold">{r.name}{r.vars.المبلغ && audience === "debtors" ? <span className="mr-2 text-sm text-red-600">{r.vars.المبلغ}</span> : null}</p>
                    <p className="line-clamp-2 text-xs text-stone-500">{text}</p></div>
                  {link ? <a href={link} target="_blank" className="btn-ghost btn-sm shrink-0 text-emerald-700">{I.whatsapp} إرسال</a> : <span className="shrink-0 text-xs text-stone-400">لا يوجد رقم</span>}
                </li>);
            })}</ul>
          )}
        </Section>
      </div>
    </div>
  );
}
