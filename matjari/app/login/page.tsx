"use client";
import { useSP } from "@/lib/page";
import { redirect } from "@/lib/nav";
import { get } from "@/lib/db";
import { currentUser } from "@/lib/auth";
import Logo from "@/components/Logo";
import LoginForm from "./LoginForm";
import GoogleEnter from "./GoogleEnter";
import { SubmitButton } from "@/components/client";
import { restoreFirstRun } from "./actions";


export default function LoginPage() {
  const searchParams = useSP() as Record<string, string | undefined>;
  if (currentUser()) redirect("/");
  const firstRun = get<{ c: number }>("SELECT COUNT(*) AS c FROM users")!.c === 0;
  const store = get<{ name: string }>("SELECT name FROM stores ORDER BY id LIMIT 1");
  return (
    <div className="flex min-h-screen items-center justify-center bg-brand-900 p-4" style={{ backgroundImage: "radial-gradient(circle at 20% 10%, rgba(212,171,69,.12), transparent 40%), radial-gradient(circle at 80% 90%, rgba(91,124,192,.25), transparent 45%)" }}>
      <div className="w-full max-w-md">
        <div className="mb-6 flex flex-col items-center text-center text-white">
          <Logo size={64} />
          <h1 className="mt-4 font-display text-3xl font-extrabold">{store?.name ?? "متجري"}</h1>
          <p className="mt-1 text-sm text-brand-200">المحاسبة · نقاط البيع · المخزون</p>
        </div>
        <div className="card p-7">
          <h2 className="mb-1 text-lg font-bold text-brand-900">{firstRun ? "إعداد المحل لأول مرة" : "تسجيل الدخول"}</h2>
          <p className="mb-5 text-sm text-stone-500">{firstRun ? "أدخل بيانات المحل وأنشئ حساب صاحب المحل." : "أدخل بيانات حسابك."}</p>
          {searchParams.ok && <div className="mb-4 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{searchParams.ok}</div>}
          {searchParams.err && <div className="mb-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{searchParams.err}</div>}
          {!firstRun && <GoogleEnter />}
          <LoginForm firstRun={firstRun} />
        </div>
        {firstRun && (
          <form action={restoreFirstRun} className="card mt-4 space-y-3 p-5">
            <p className="text-sm font-bold text-brand-900">عندك نسخة احتياطية؟</p>
            <p className="text-xs text-stone-500">من جوال سابق أو من برنامج «متجري» على الكمبيوتر — استعدها بدل إعداد محل جديد.</p>
            <input type="file" name="file" className="input" />
            <SubmitButton className="btn-ghost w-full" pendingText="جارٍ الاستعادة...">استعادة النسخة</SubmitButton>
          </form>
        )}
      </div>
    </div>
  );
}
