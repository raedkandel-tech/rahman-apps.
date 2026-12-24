"use client";
import { useSP } from "@/lib/page";
import { redirect } from "@/lib/nav";
import { get, getSettings } from "@/lib/db";
import { createSession, currentUser } from "@/lib/auth";
import { teacherMode } from "@/lib/share";
import { GoogleLogin } from "@/components/GoogleLogin";
import LoginForm from "./LoginForm";
import { SubmitButton } from "@/components/client";
import { restoreFirstRun } from "./actions";
import Logo from "@/components/Logo";


export default function LoginPage() {
  const searchParams = useSP() as Record<string, string | undefined>;
  if (currentUser()) redirect("/");
  // a teacher's phone opens with its code, not a password
  if (teacherMode()) {
    const t = get<{ id: number }>("SELECT id FROM users WHERE username = 'teacher'");
    if (t) void createSession(t.id).then(() => location.replace("/"));
    return null;
  }
  const firstRun = get<{ c: number }>("SELECT COUNT(*) AS c FROM users")!.c === 0;
  const s = getSettings();
  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-brand-900 p-4">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-[0.07]"
        style={{
          backgroundImage:
            "radial-gradient(circle at 25% 25%, #e3c470 1.5px, transparent 1.5px), radial-gradient(circle at 75% 75%, #e3c470 1.5px, transparent 1.5px)",
          backgroundSize: "36px 36px",
        }}
      />
      <div className="relative w-full max-w-md">
        <div className="mb-6 flex flex-col items-center text-center text-white">
          <Logo size={72} />
          <h1 className="mt-4 font-display text-3xl font-bold">{s.academy_name}</h1>
          <p className="mt-1 text-sm text-brand-200">النظام الإداري والمالي</p>
        </div>
        <div className="card p-7">
          <h2 className="mb-1 text-lg font-bold text-brand-900">{firstRun ? "إنشاء حساب المدير" : "تسجيل الدخول"}</h2>
          <p className="mb-5 text-sm text-stone-500">
            {firstRun
              ? "هذه أول مرة تشغّل فيها النظام. أنشئ حساب المدير العام للبدء."
              : "أدخل بيانات حسابك للمتابعة."}
          </p>
          {searchParams.ok && <div className="mb-4 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{searchParams.ok}</div>}
          {searchParams.revoked && <div className="mb-4 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">أوقفت الإدارة وصول حسابك إلى الحلقات، فحُذفت بياناتها من هذا الجهاز.</div>}
          {searchParams.err && <div className="mb-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{searchParams.err}</div>}
          <LoginForm firstRun={firstRun} />
          <div className="my-4 flex items-center gap-3 text-xs text-stone-400"><span className="h-px flex-1 bg-stone-200" />أو<span className="h-px flex-1 bg-stone-200" /></div>
          <GoogleLogin />
          {firstRun && <p className="mt-2 text-center text-xs text-stone-500">جوال جديد؟ ادخل بحسابك (Google أو حساب المدرسة) فتعود بيانات الأكاديمية كلها.</p>}
          <a href="/privacy.html" className="mt-2 block text-center text-xs text-stone-400 underline">سياسة الخصوصية</a>
          <a href="/teacher/" className="mt-4 block text-center text-sm text-brand-700 underline" data-testid="teacher-link">أنا معلم ومعي رمز (بدل الحساب) من المدير</a>
        </div>
        {firstRun && (
          <div className="card mt-4 p-5">
            <p className="mb-1 text-sm font-bold text-brand-900">عندك حساب من إدارة المدرسة؟</p>
            <p className="mb-4 text-xs text-stone-500">معلم، إداري، أو مختبِر: ادخل باسم المستخدم وكلمة المرور التي وصلتك من المدير.</p>
            <LoginForm firstRun={false} />
          </div>
        )}
        {firstRun && (
          <form action={restoreFirstRun} className="card mt-4 space-y-3 p-5">
            <p className="text-sm font-bold text-brand-900">عندك نسخة احتياطية؟</p>
            <p className="text-xs text-stone-500">من جوال سابق أو من برنامج الأكاديمية على الكمبيوتر — استعدها بدل إنشاء حساب جديد.</p>
            <input type="file" name="file" className="input" />
            <SubmitButton className="btn-ghost w-full" pendingText="جارٍ الاستعادة...">استعادة النسخة</SubmitButton>
          </form>
        )}
        <p className="mt-6 text-center font-display text-lg text-gold-300">﴿ وَرَتِّلِ الْقُرْآنَ تَرْتِيلًا ﴾</p>
      </div>
    </div>
  );
}
