"use client";
import { useSP } from "@/lib/page";
import { currency } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { Flash, PageHeader, Section } from "@/components/ui";
import { ConfirmButton, SubmitButton } from "@/components/client";
import { I } from "@/components/icons";
import { CURRENCIES, thisMonth } from "@/lib/utils";
import { InstallCard, SyncPanel } from "@/components/Sync";
import { CloudCard } from "@/components/CloudCard";
import { BackupButton, ExcelButton } from "@/components/FileButtons";
import { setting } from "@/lib/db";
import { changePassword, demoAction, restoreBackup, saveSettings, wipeAction } from "./actions";

export default function SettingsPage() {
  const searchParams = useSP() as { ok?: string; err?: string };
  const u = requireUser();
  const sp = searchParams;
  const c = currency();
  const lastBackup = setting("last_backup");
  return (
    <>
      <PageHeader title="الإعدادات" />
      <Flash msg={sp.ok} />
      <div className="mb-6 grid gap-4"><CloudCard /><InstallCard /><details className="card card-pad"><summary className="cursor-pointer text-sm font-semibold text-stone-600">مزامنة جهازين برمز (اختياري)</summary><div className="mt-4"><SyncPanel app="hisabati" /></div></details></div>
      {sp.err && <div className="mb-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{sp.err}</div>}
      <div className="grid gap-5 lg:grid-cols-2">
        <Section title="عام">
          <form action={saveSettings} className="space-y-3 p-5">
            <label className="label">اسمك</label><input name="name" defaultValue={u.name} className="input" />
            <label className="label">العملة الأساسية</label>
            <select name="main_currency" defaultValue={c.code} className="input">{(["SYP", "USD"] as const).map((k) => <option key={k} value={k}>{CURRENCIES[k].label} ({CURRENCIES[k].symbol})</option>)}</select>
            <p className="text-xs text-stone-500">تُحسب بها الميزانية والأهداف، وتظهر أولاً. ولكل محفظة عملتها (من صفحة المحافظ).</p>
            <SubmitButton>حفظ</SubmitButton>
          </form>
        </Section>
        <Section title="تغيير كلمة المرور">
          <form action={changePassword} className="space-y-3 p-5">
            <input name="old" type="password" required placeholder="كلمة المرور الحالية" className="input" />
            <input name="new" type="password" required placeholder="كلمة المرور الجديدة" className="input" />
            <SubmitButton className="btn-ghost">تغيير</SubmitButton>
          </form>
        </Section>
        <Section title="النسخ الاحتياطي">
          <div className="space-y-3 p-5 text-sm">
            <p className="text-stone-600">بياناتك محفوظة داخل هذا الجهاز فقط. احفظ نسخة أسبوعياً: على الآيفون اختر «حفظ في الملفات» (iCloud) أو أرسلها لنفسك على واتساب.</p>
            {lastBackup ? <p className="text-xs text-stone-500">آخر نسخة: {lastBackup}</p> : <p className="text-xs font-semibold text-amber-700">لم تحفظ أي نسخة بعد</p>}
            <div className="flex flex-wrap gap-2">
              <BackupButton />
            </div>
            <form action={restoreBackup} className="space-y-2 border-t border-stone-100 pt-3">
              <p className="text-red-700">استعادة نسخة (تستبدل كل البيانات الحالية). تقبل أيضاً النسخة المأخوذة من برنامج الكمبيوتر:</p>
              <input type="file" name="file" className="input" />
              <ConfirmButton className="btn-danger" message="استبدال بياناتك الحالية بالنسخة المختارة؟">استعادة</ConfirmButton>
            </form>
          </div>
        </Section>
        <Section title="تصدير وبيانات تجريبية">
          <div className="space-y-4 p-5 text-sm">
            <div className="flex flex-wrap gap-2">
              <ExcelButton m={thisMonth()} label="حركات هذا الشهر (Excel)" />
              <ExcelButton y={thisMonth().slice(0, 4)} label="السنة كاملة (Excel)" />
            </div>
            <form action={demoAction}><SubmitButton className="btn-gold">تحميل بيانات تجريبية (6 أشهر)</SubmitButton></form>
            <form action={wipeAction} className="border-t border-stone-100 pt-3">
              <p className="mb-2 text-red-700">مسح كل الحركات والديون والأهداف والالتزامات (تبقى المحافظ والبنود).</p>
              <div className="flex gap-2"><input name="confirm" placeholder="اكتب: احذف" className="input w-40" /><ConfirmButton>مسح</ConfirmButton></div>
            </form>
          </div>
        </Section>
      </div>
    </>
  );
}
