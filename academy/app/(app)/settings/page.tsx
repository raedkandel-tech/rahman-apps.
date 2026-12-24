"use client";
import { useSP } from "@/lib/page";
import Link from "next/link";
import { all, getSettings } from "@/lib/db";
import { InstallCard, SyncPanel } from "@/components/Sync";
import { CloudCard } from "@/components/CloudCard";
import { cloudSpace } from "@/lib/cloudStore";
import { syncCode } from "@/lib/sync";
import { BackupButton } from "@/components/FileButtons";
import { storeSetting } from "@/lib/backupInfo";
import { requireUser } from "@/lib/auth";
import { Field, Flash, PageHeader, Section, TableWrap, Badge } from "@/components/ui";
import { CurSelect } from "@/components/ui";
import { TZ_LIST } from "@/lib/tz";
import { ConfirmButton, SubmitButton } from "@/components/client";
import { I } from "@/components/icons";
import { ExcelBar, ExcelHub } from "@/components/ExcelTools";
import { addPlan, addProgram, changePassword, demoData, restoreBackup, saveSettings, togglePlan, toggleProgram, updatePlan, wipeAll } from "./actions";

const TABS = [["general", "بيانات الأكاديمية"], ["programs", "البرامج والباقات"], ["backup", "النسخ الاحتياطي"], ["data", "استيراد وبيانات"]] as const;

export default function Settings() {
  const searchParams = useSP() as { tab?: string; ok?: string };
  requireUser("settings");
  const sp = searchParams;
  const tab = sp.tab ?? "general";
  const s = getSettings();
  const programs = all<{ id: number; name: string; description: string | null; active: number; n: number }>("SELECT p.*, (SELECT COUNT(*) FROM students s WHERE s.program_id = p.id AND s.status='active') AS n FROM programs p ORDER BY p.id");
  const plans = all<{ id: number; name: string; sessions_per_week: number; monthly_fee: number; active: number; n: number }>("SELECT p.*, (SELECT COUNT(*) FROM students s WHERE s.plan_id = p.id AND s.status='active') AS n FROM plans p ORDER BY sessions_per_week");
  const lastBackup = storeSetting("last_backup");

  return (
    <div>
      <PageHeader title="الإعدادات" />
      <Flash msg={sp.ok} />
      <div className="mb-6 grid gap-4">
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900" data-testid="sync-warning">
          ⚠️ هذا الحفظ لأجهزة الإدارة فقط. للمعلم: افتح صفحة المعلم واضغط «إنشاء حساب له» فيرى حلقاته فقط.
        </p>
        <CloudCard />
        {/* the old way (a sync code) is retired: shown only to a device still using it, so it can move */}
        {!cloudSpace() && !!syncCode() && (
          <div className="card card-pad space-y-2" data-testid="old-sync">
            <p className="text-sm font-semibold text-amber-800">هذا الجهاز ما زال على المزامنة القديمة (برمز). سجّل الدخول في بطاقة «حفظ البيانات على الخادم» أعلاه لنقله، ثم افصل المزامنة القديمة من هنا.</p>
            <details><summary className="cursor-pointer text-xs text-stone-500">المزامنة القديمة</summary><div className="mt-3"><SyncPanel app="academy" /></div></details>
          </div>
        )}
        <InstallCard />
      </div>
      <div className="mb-6 flex flex-wrap gap-1 rounded-2xl bg-stone-100 p-1">
        {TABS.map(([k, l]) => <Link key={k} href={`/settings?tab=${k}`} className={`rounded-xl px-4 py-2 text-sm font-semibold ${tab === k ? "bg-white text-brand-800 shadow-sm" : "text-stone-500 hover:text-stone-800"}`}>{l}</Link>)}
      </div>

      {tab === "general" && (
        <form action={saveSettings} className="space-y-6">
          <Section title="بيانات الأكاديمية (تظهر في الفواتير والشهادات)">
            <div className="grid gap-4 p-5 sm:grid-cols-2">
              <Field label="اسم الأكاديمية"><input name="academy_name" defaultValue={s.academy_name} className="input" /></Field>
              <Field label="الشعار النصي"><input name="academy_slogan" defaultValue={s.academy_slogan} className="input" /></Field>
              <Field label="مدير الأكاديمية (الموقّع الافتراضي)"><input name="director" defaultValue={s.director} className="input" /></Field>
              <Field label="هاتف / واتساب الأكاديمية"><input name="phone" defaultValue={s.phone} className="input" dir="ltr" /></Field>
              <Field label="البريد الإلكتروني"><input name="email" defaultValue={s.email} className="input" dir="ltr" /></Field>
              <Field label="رابط مجموعة واتساب"><input name="whatsapp_group" defaultValue={s.whatsapp_group} className="input" dir="ltr" placeholder="https://chat.whatsapp.com/..." /></Field>
            </div>
          </Section>
          <Section title="المالية والترقيم">
            <div className="grid gap-4 p-5 sm:grid-cols-3">
              <Field label="العملة الافتراضية للطلاب الجدد"><CurSelect value={s.currency} /></Field>
              <Field label="توقيت الأكاديمية (أوقات الحلقات مكتوبة به)">
                <select name="timezone" defaultValue={s.timezone || "Asia/Damascus"} className="input">{TZ_LIST.map(([l, z]) => <option key={z} value={z}>{l}</option>)}</select>
              </Field>
              <Field label="مهلة السداد (أيام)"><input name="invoice_due_days" type="number" min={0} defaultValue={s.invoice_due_days} className="input" /></Field>
              <Field label="بادئة الفواتير"><input name="invoice_prefix" defaultValue={s.invoice_prefix} className="input" dir="ltr" /></Field>
              <Field label="بادئة سندات القبض"><input name="receipt_prefix" defaultValue={s.receipt_prefix} className="input" dir="ltr" /></Field>
              <Field label="بادئة الشهادات"><input name="certificate_prefix" defaultValue={s.certificate_prefix} className="input" dir="ltr" /></Field>
              <Field label="تذييل الفاتورة والسند" className="sm:col-span-3"><input name="invoice_footer" defaultValue={s.invoice_footer} className="input" /></Field>
              <Field label="رسالة تذكير الدفع (واتساب) — متغيرات: {الطالب} {الشهر} {المبلغ}" className="sm:col-span-3"><textarea name="wa_reminder" rows={3} defaultValue={s.wa_reminder} className="input" /></Field>
            </div>
          </Section>
          <SubmitButton>حفظ الإعدادات</SubmitButton>
        </form>
      )}

      {tab === "programs" && (
        <>
        <div className="mb-4 flex justify-end"><ExcelBar ids={["programs", "plans"]} /></div>
        <div className="grid gap-6 lg:grid-cols-2">
          <Section title="البرامج التعليمية">
            <TableWrap><table className="table"><tbody>{programs.map((p) => (
              <tr key={p.id}><td><b>{p.name}</b><div className="text-xs text-stone-400">{p.n} طالب نشط</div></td><td>{p.active ? <Badge tone="green">مفعّل</Badge> : <Badge>معطّل</Badge>}</td>
                <td className="text-left"><form action={toggleProgram.bind(null, p.id)}><button className="btn-ghost btn-sm">{p.active ? "تعطيل" : "تفعيل"}</button></form></td></tr>
            ))}</tbody></table></TableWrap>
            <form action={addProgram} className="flex gap-2 border-t border-stone-100 p-4"><input name="name" required placeholder="اسم برنامج جديد" className="input" /><SubmitButton className="btn-primary">إضافة</SubmitButton></form>
          </Section>
          <Section title="الباقات والرسوم الشهرية">
            <div className="divide-y divide-stone-100">{plans.map((p) => (
              <form key={p.id} action={updatePlan.bind(null, p.id)} className={`grid grid-cols-12 items-end gap-2 p-4 ${p.active ? "" : "opacity-50"}`}>
                <Field label="الاسم" className="col-span-5"><input name="name" defaultValue={p.name} className="input py-1.5" /></Field>
                <Field label="حصص/أسبوع" className="col-span-3"><input name="sessions_per_week" type="number" min={1} defaultValue={p.sessions_per_week} className="input py-1.5" /></Field>
                <Field label="الرسوم" className="col-span-4"><input name="monthly_fee" type="number" step="0.01" defaultValue={p.monthly_fee} className="input py-1.5" /></Field>
                <label className="col-span-12 flex items-center gap-2 text-xs text-stone-500"><input type="checkbox" name="apply" value="1" /> تطبيق الرسوم الجديدة على {p.n} طالب في هذه الباقة</label>
                <div className="col-span-12 flex gap-2"><SubmitButton className="btn-primary btn-sm">حفظ</SubmitButton><button formAction={togglePlan.bind(null, p.id)} className="btn-ghost btn-sm">{p.active ? "تعطيل" : "تفعيل"}</button></div>
              </form>))}
            </div>
            <form action={addPlan} className="grid grid-cols-12 items-end gap-2 border-t border-stone-100 bg-paper/60 p-4">
              <Field label="باقة جديدة" className="col-span-5"><input name="name" required className="input py-1.5" placeholder="5 مرات أسبوعياً" /></Field>
              <Field label="حصص/أسبوع" className="col-span-3"><input name="sessions_per_week" type="number" min={1} defaultValue={5} className="input py-1.5" /></Field>
              <Field label="الرسوم" className="col-span-4"><input name="monthly_fee" type="number" step="0.01" required className="input py-1.5" /></Field>
              <div className="col-span-12"><SubmitButton className="btn-primary btn-sm">إضافة باقة</SubmitButton></div>
            </form>
          </Section>
        </div>
        </>
      )}

      {tab === "backup" && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Section title="أخذ نسخة احتياطية">
            <div className="space-y-4 p-5 text-sm">
              <p className="text-stone-600">كل بيانات الأكاديمية محفوظة داخل هذا الجوال فقط. احفظ نسخة أسبوعياً على الأقل: على الآيفون اختر «حفظ في الملفات» (iCloud Drive) أو أرسلها لنفسك على واتساب.</p>
              <BackupButton className="btn-gold" />
              {lastBackup ? <p className="text-xs text-stone-500">آخر نسخة: {lastBackup}</p> : <p className="text-xs font-semibold text-amber-700">لم تحفظ أي نسخة بعد</p>}
            </div>
          </Section>
          <Section title="كلمة المرور">
            <form action={changePassword} className="space-y-3 p-5">
              <input name="old" type="password" required placeholder="كلمة المرور الحالية" className="input" />
              <input name="new" type="password" required placeholder="كلمة المرور الجديدة (6 أحرف على الأقل)" className="input" />
              <SubmitButton className="btn-ghost">تغيير كلمة المرور</SubmitButton>
            </form>
          </Section>
          <Section title="استعادة نسخة احتياطية">
            <form action={restoreBackup} className="space-y-4 p-5 text-sm">
              <p className="rounded-xl bg-amber-50 p-3 text-amber-800">⚠️ الاستعادة تستبدل كل البيانات الحالية بمحتوى النسخة، ثم ستحتاج لتسجيل الدخول من جديد. تقبل أيضاً النسخة المأخوذة من برنامج الأكاديمية على الكمبيوتر.</p>
              <input type="file" name="file" required className="input" />
              <ConfirmButton message="استبدال كل البيانات الحالية بالنسخة المختارة؟" className="btn-danger">استعادة</ConfirmButton>
            </form>
          </Section>
        </div>
      )}

      {tab === "data" && (
        <div className="grid gap-6 lg:grid-cols-2">
          <div><ExcelHub /></div>
          <div className="space-y-6">
            <Section title="بيانات تجريبية">
              <form action={demoData} className="space-y-3 p-5 text-sm">
                <p className="text-stone-600">لتجربة النظام قبل إدخال بياناتك الحقيقية: يضيف 4 معلمين و24 طالباً مع 6 أشهر من الفواتير والدفعات والتقارير. يعمل فقط إن لم يكن هناك طلاب.</p>
                <SubmitButton className="btn-ghost" pendingText="جارٍ التحميل...">تحميل البيانات التجريبية</SubmitButton>
              </form>
            </Section>
            <Section title="مسح كل البيانات">
              <form action={wipeAll} className="space-y-3 p-5 text-sm">
                <p className="text-stone-600">يحذف الطلاب والمعلمين والفواتير والدفعات والتقارير — ويُبقي المستخدمين والإعدادات والبرامج. احفظ نسخة احتياطية قبل المسح.</p>
                <input name="confirm" placeholder="اكتب: احذف" className="input" />
                <ConfirmButton message="مسح جميع البيانات التشغيلية؟" className="btn-danger">مسح البيانات</ConfirmButton>
              </form>
            </Section>
          </div>
        </div>
      )}
    </div>
  );
}
