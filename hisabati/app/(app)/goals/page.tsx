"use client";
import { useSP } from "@/lib/page";
import { all, currency } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { Badge, Empty, Flash, PageHeader, Section } from "@/components/ui";
import { ExcelBar } from "@/components/ExcelTools";
import { ConfirmButton, SubmitButton } from "@/components/client";
import { dateLabel, money, today } from "@/lib/utils";
import { addGoal, contribute, deleteGoal, toggleGoal } from "./actions";

export default function GoalsPage() {
  const searchParams = useSP() as { ok?: string; err?: string };
  requireUser();
  const sp = searchParams;
  const { symbol, decimals } = currency();
  const M = (n: number) => money(n, symbol, decimals);
  const goals = all<{ id: number; name: string; icon: string | null; target: number; target_date: string | null; done: number; saved: number; created_at: string }>(
    "SELECT g.*, COALESCE((SELECT SUM(amount) FROM goal_moves m WHERE m.goal_id = g.id),0) AS saved FROM goals g ORDER BY g.done, g.id");
  return (
    <>
      <PageHeader title="أهداف الادخار" subtitle="خصّص مبالغ لأهدافك (عيد، مدرسة، سيارة، طوارئ...) وتابع تقدّمك" actions={<ExcelBar ids={["goals"]} />} />
      <Flash msg={sp.ok} />
      {sp.err && <div className="mb-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{sp.err}</div>}
      <div className="grid gap-5 xl:grid-cols-[1fr_320px]">
        <div className="grid content-start gap-4 md:grid-cols-2">
          {goals.length === 0 && <div className="card md:col-span-2"><Empty>لا توجد أهداف بعد — ابدأ بهدف صغير مثل «صندوق الطوارئ» 🛟</Empty></div>}
          {goals.map((g) => {
            const pct = Math.min(100, (g.saved / g.target) * 100);
            const monthsLeft = g.target_date ? Math.max(1, Math.round((new Date(g.target_date).getTime() - Date.now()) / (30 * 864e5))) : null;
            const perMonth = monthsLeft && g.saved < g.target ? (g.target - g.saved) / monthsLeft : null;
            return (
              <div key={g.id} className={`card p-5 ${g.done ? "opacity-60" : ""}`}>
                <div className="flex items-start justify-between">
                  <div><p className="text-3xl">{g.icon}</p><p className="mt-1 text-lg font-bold">{g.name}</p>{g.target_date && <p className="text-xs text-stone-500">قبل {dateLabel(g.target_date)}</p>}</div>
                  {g.saved >= g.target ? <Badge tone="green">تحقق 🎉</Badge> : g.done ? <Badge>مؤرشف</Badge> : null}
                </div>
                <div className="mt-4 flex justify-between text-sm"><b className="tabular-nums">{M(g.saved)}</b><span className="text-stone-500">من {M(g.target)}</span></div>
                <div className="mt-1 h-3 overflow-hidden rounded-full bg-stone-100"><div className="h-full rounded-full bg-gradient-to-l from-gold-400 to-brand-500" style={{ width: `${pct}%` }} /></div>
                <p className="mt-1 text-xs text-stone-500">{Math.round(pct)}٪{perMonth ? ` · تحتاج ${M(perMonth)} شهرياً` : ""}</p>
                {!g.done && (
                  <form action={contribute.bind(null, g.id)} className="mt-4 flex gap-1.5">
                    <input name="amount" inputMode="decimal" required placeholder="مبلغ" className="input py-1.5" />
                    <select name="dir" className="input w-24 py-1.5"><option value="in">إضافة</option><option value="out">سحب</option></select>
                    <SubmitButton className="btn-primary btn-sm">✓</SubmitButton>
                  </form>
                )}
                <div className="mt-3 flex gap-3 text-xs">
                  <form action={toggleGoal.bind(null, g.id)}><button className="text-stone-500 hover:underline">{g.done ? "إعادة تفعيل" : "أرشفة"}</button></form>
                  <form action={deleteGoal.bind(null, g.id)}><ConfirmButton className="text-red-500 hover:underline" message="حذف الهدف؟">حذف</ConfirmButton></form>
                </div>
              </div>
            );
          })}
        </div>
        <Section title="هدف جديد" className="self-start">
          <form action={addGoal} className="space-y-3 p-5">
            <input name="name" required placeholder="الهدف (مثال: صندوق الطوارئ)" className="input" />
            <input name="target" required inputMode="decimal" placeholder="المبلغ المطلوب" className="input" />
            <div><label className="label">قبل تاريخ (اختياري)</label><input type="date" name="target_date" min={today()} className="input" /></div>
            <input name="icon" placeholder="رمز: 🛟 🚗 🏠 🎓 🕋 💍" className="input" />
            <SubmitButton className="btn-primary w-full">إضافة</SubmitButton>
            <p className="text-xs text-stone-500">الأهداف «تخصيص» للمال: المبلغ يبقى في محفظتك (يفضّل محفظة الحصّالة) لكنك تعرف لأي هدف هو.</p>
          </form>
        </Section>
      </div>
    </>
  );
}
