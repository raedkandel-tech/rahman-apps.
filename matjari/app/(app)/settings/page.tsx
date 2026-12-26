"use client";
import { useSP } from "@/lib/page";
import { ExcelButton } from "@/components/FileButtons";
import Link from "next/link";
import { getStore } from "@/lib/db";
import { InstallCard, SyncPanel } from "@/components/Sync";
import { CloudCard } from "@/components/CloudCard";
import { BackupButton } from "@/components/FileButtons";
import { storeSetting } from "@/lib/backupInfo";
import { requireUser } from "@/lib/auth";
import { Flash, PageHeader, Section } from "@/components/ui";
import { ConfirmButton, SubmitButton } from "@/components/client";
import { I } from "@/components/icons";
import { changePassword, demoAction, importCustomers, importProducts, restoreBackup, saveStore, wipeAction } from "./actions";

const TABS = [["store", "بيانات المحل"], ["data", "استيراد وتصدير Excel"], ["backup", "النسخ الاحتياطي"], ["devices", "الأجهزة"]] as const;

export default function SettingsPage() {
  const searchParams = useSP() as { tab?: string; ok?: string; err?: string };
  const u = requireUser("settings");
  const sp = searchParams;
  const tab = sp.tab ?? "store";
  const st = getStore(u.store_id);
  const lastBackup = storeSetting("last_backup");
  return (
    <>
      <PageHeader title="الإعدادات" />
      <div className="mb-5 flex flex-wrap gap-1.5">{TABS.map(([k, l]) => (
        <Link key={k} href={`/settings?tab=${k}`} className={`rounded-xl px-4 py-2 text-sm font-semibold ${tab === k ? "bg-brand-800 text-white" : "bg-white text-stone-600 ring-1 ring-stone-200 hover:bg-stone-50"}`}>{l}</Link>
      ))}</div>
      <Flash msg={sp.ok} />
      <div className="mb-6 grid gap-4"><CloudCard /><SyncPanel app="matjari" /><InstallCard /></div>
      {sp.err && <div className="mb-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{sp.err}</div>}

      {tab === "store" && (
        <form action={saveStore} className="card grid gap-4 p-6 md:grid-cols-2">
          <F l="اسم المحل"><input name="name" defaultValue={st.name} className="input" /></F>
          <F l="النشاط (يظهر تحت الاسم)"><input name="activity" defaultValue={st.activity ?? ""} className="input" /></F>
          <F l="الهاتف"><input name="phone" defaultValue={st.phone ?? ""} className="input" dir="ltr" /></F>
          <F l="العنوان"><input name="address" defaultValue={st.address ?? ""} className="input" /></F>
          <F l="رمز العملة"><input name="currency_symbol" defaultValue={st.currency_symbol} className="input" /></F>
          <F l="عدد الخانات العشرية"><select name="decimals" defaultValue={st.decimals} className="input"><option value={0}>بدون كسور (0)</option><option value={2}>خانتان (0.00)</option></select></F>
          <F l="حد تنبيه نفاد الكمية (افتراضي لكل الأصناف)"><input name="low_stock_default" defaultValue={st.low_stock_default} inputMode="numeric" className="input" /></F>
          <label className="flex items-center gap-2 self-end pb-3 text-sm"><input type="checkbox" name="allow_negative_stock" defaultChecked={!!st.allow_negative_stock} /> السماح بالبيع حتى لو كانت الكمية في البرنامج صفراً</label>
          <F l="تذييل الإيصال" className="md:col-span-2"><textarea name="receipt_footer" defaultValue={st.receipt_footer ?? ""} rows={2} className="input" /></F>
          <F l="رسالة تذكير الدين عبر واتساب — المتغيرات: {الاسم} {المحل} {المبلغ}" className="md:col-span-2"><textarea name="wa_debt_template" defaultValue={st.wa_debt_template ?? ""} rows={3} className="input" /></F>
          <div className="md:col-span-2"><SubmitButton>حفظ الإعدادات</SubmitButton></div>
        </form>
      )}

      {tab === "data" && (
        <div className="grid gap-5 lg:grid-cols-2">
          <Section title="استيراد الأصناف من Excel">
            <form action={importProducts} className="space-y-3 p-5 text-sm">
              <p className="text-stone-600">كل سطر = مقاس/لون واحد. الأعمدة: <b>الاسم، القسم، الماركة، المقاس، اللون، الكمية، سعر الشراء، سعر البيع، الباركود</b>. الأسطر التي تحمل نفس الاسم تصبح صنفاً واحداً بعدة مقاسات.</p>
              <ExcelButton q="type=template" className="link" label="تنزيل ملف نموذجي" />
              <input type="file" name="file" accept=".xlsx,.xls,.csv" className="input" />
              <SubmitButton>استيراد الأصناف</SubmitButton>
            </form>
          </Section>
          <Section title="استيراد الزبائن وديونهم القديمة">
            <form action={importCustomers} className="space-y-3 p-5 text-sm">
              <p className="text-stone-600">الأعمدة: <b>الاسم، الهاتف، الدين</b>. يُسجَّل الدين كرصيد سابق في دفتر كل زبون.</p>
              <input type="file" name="file" accept=".xlsx,.xls,.csv" className="input" />
              <SubmitButton>استيراد الزبائن</SubmitButton>
            </form>
          </Section>
          <Section title="تصدير إلى Excel">
            <div className="flex flex-wrap gap-2 p-5">
              <ExcelButton q="type=stock" className="btn-ghost" label="المخزون والأسعار" />
              <ExcelButton q="type=sales" className="btn-ghost" label="المبيعات (هذا الشهر)" />
              <ExcelButton q="type=customers" className="btn-ghost" label="الزبائن والديون" />
              <ExcelButton q="type=report" className="btn-ghost" label="تقرير الأرباح" />
            </div>
          </Section>
          <Section title="بيانات تجريبية / مسح">
            <div className="space-y-4 p-5 text-sm">
              <form action={demoAction}><p className="mb-2 text-stone-600">لتجربة البرنامج: أصناف ألبسة، زبائن، موردون، ومبيعات 45 يوماً.</p><SubmitButton className="btn-gold">تحميل بيانات تجريبية</SubmitButton></form>
              <form action={wipeAction} className="border-t border-stone-100 pt-4">
                <p className="mb-2 text-red-700">مسح كل الأصناف والفواتير والزبائن (تبقى الإعدادات وحسابك). احفظ نسخة احتياطية قبل المسح.</p>
                <div className="flex gap-2"><input name="confirm" placeholder="اكتب: احذف" className="input w-40" /><ConfirmButton>مسح كل البيانات</ConfirmButton></div>
              </form>
            </div>
          </Section>
        </div>
      )}

      {tab === "backup" && (
        <div className="grid gap-5 lg:grid-cols-2">
          <Section title="أخذ نسخة احتياطية">
            <div className="space-y-3 p-5 text-sm">
              <p className="text-stone-600">كل بيانات المحل محفوظة داخل هذا الجوال فقط. احفظ نسخة أسبوعياً على الأقل: على الآيفون اختر «حفظ في الملفات» (iCloud Drive) أو أرسلها لنفسك على واتساب.</p>
              <BackupButton />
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
            <form action={restoreBackup} className="space-y-3 p-5 text-sm">
              <p className="text-red-700">ستحلّ النسخة المختارة محل كل البيانات الحالية. تقبل أيضاً النسخة المأخوذة من برنامج «متجري» على الكمبيوتر.</p>
              <input type="file" name="file" className="input" />
              <ConfirmButton className="btn-danger" message="استبدال كل البيانات الحالية بالنسخة المختارة؟">استعادة</ConfirmButton>
            </form>
          </Section>
        </div>
      )}

      {tab === "devices" && (
        <div className="grid gap-5 lg:grid-cols-2">
          <Section title="قارئ الباركود مع الجوال">
            <div className="space-y-2 p-5 text-sm text-stone-700">
              <p>أي قارئ باركود <b>بلوتوث</b> يعمل مع الآيفون والأندرويد مثل لوحة المفاتيح.</p>
              <ol className="list-decimal space-y-1 pr-5">
                <li>فعّل البلوتوث في الجوال واقرن القارئ (وضع HID / Keyboard).</li>
                <li>افتح «الكاشير» واضغط في خانة البحث، ثم امسح الملصق: يُضاف الصنف للفاتورة مباشرة.</li>
                <li>للأصناف بدون باركود: اطبع ملصقات من «الأصناف ← طباعة ملصقات».</li>
              </ol>
              <p className="text-xs text-stone-500">بدون قارئ: ابحث عن الصنف بالاسم أو المقاس أو اللون.</p>
            </div>
          </Section>
          <Section title="الطباعة وإرسال الفواتير">
            <div className="space-y-2 p-5 text-sm text-stone-700">
              <ol className="list-decimal space-y-1 pr-5">
                <li>من صفحة الإيصال أو الفاتورة اضغط «طباعة».</li>
                <li>على الآيفون: تعمل مباشرة مع أي طابعة تدعم <b>AirPrint</b> على نفس الواي فاي.</li>
                <li>أو اختر «مشاركة» من نافذة الطباعة لحفظ الفاتورة PDF وإرسالها للزبون على واتساب.</li>
              </ol>
              <p className="text-xs text-stone-500">الطابعات الحرارية الصغيرة بالبلوتوث تحتاج غالباً تطبيق الشركة المصنّعة؛ الأسهل إرسال الفاتورة PDF.</p>
            </div>
          </Section>
        </div>
      )}
    </>
  );
}
function F({ l, children, className = "" }: { l: string; children: React.ReactNode; className?: string }) {
  return <div className={className}><label className="label">{l}</label>{children}</div>;
}
