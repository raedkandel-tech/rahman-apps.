"use client";
import { useActionState } from "react";
import { loginAction, setupAction, type LoginState } from "./actions";

export default function LoginForm({ firstRun }: { firstRun: boolean }) {
  const [state, action, pending] = useActionState<LoginState, FormData>(firstRun ? setupAction : loginAction, {});
  return (
    <form action={action} className="space-y-4">
      {firstRun && (
        <div>
          <label className="label">الاسم الكامل</label>
          <input name="name" className="input" required placeholder="مثال: الشيخ رائد قنديل" />
        </div>
      )}
      <div>
        <label className="label">اسم المستخدم</label>
        <input name="username" className="input" required autoComplete="username" dir="ltr" />
      </div>
      <div>
        <label className="label">كلمة المرور</label>
        <input name="password" type="password" className="input" required autoComplete={firstRun ? "new-password" : "current-password"} dir="ltr" />
      </div>
      {firstRun && (
        <div>
          <label className="label">تأكيد كلمة المرور</label>
          <input name="confirm" type="password" className="input" required autoComplete="new-password" dir="ltr" />
        </div>
      )}
      {state.error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{state.error}</p>}
      <button className="btn-primary w-full py-2.5" disabled={pending}>
        {pending ? "جارٍ..." : firstRun ? "إنشاء الحساب والدخول" : "دخول"}
      </button>
    </form>
  );
}
