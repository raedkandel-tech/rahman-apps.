"use client";
import { useActionState } from "react";
import { loginAction, setupAction, type LoginState } from "./actions";

export default function LoginForm({ firstRun }: { firstRun: boolean }) {
  const [state, action, pending] = useActionState<LoginState, FormData>(firstRun ? setupAction : loginAction, {});
  return (
    <form action={action} className="space-y-4">
      {firstRun && (
        <>
          <div><label className="label">اسمك</label><input name="name" className="input" required /></div>
          <div className="grid grid-cols-3 gap-2">
            <div><label className="label">ليرة نقداً</label><input name="cash" inputMode="numeric" className="input" placeholder="0" /></div>
            <div><label className="label">دولار نقداً</label><input name="usd" inputMode="decimal" className="input" placeholder="0" /></div>
            <div><label className="label">ذهب (غرام)</label><input name="gold" inputMode="decimal" className="input" placeholder="0" /></div>
          </div>
        </>
      )}
      <div><label className="label">اسم المستخدم</label><input name="username" className="input" required autoComplete="username" dir="ltr" /></div>
      <div><label className="label">كلمة المرور</label><input name="password" type="password" className="input" required dir="ltr" autoComplete={firstRun ? "new-password" : "current-password"} /></div>
      {firstRun && <div><label className="label">تأكيد كلمة المرور</label><input name="confirm" type="password" className="input" required dir="ltr" /></div>}
      {state.error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{state.error}</p>}
      <button type="submit" className="btn-primary w-full py-2.5" disabled={pending}>{pending ? "جارٍ..." : firstRun ? "ابدأ" : "دخول"}</button>
    </form>
  );
}
