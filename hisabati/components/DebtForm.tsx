import { SubmitButton } from "./client";
import { CURRENCIES } from "@/lib/utils";

export default function DebtForm({ action, wallets, today, main = "SYP" }: { action: (fd: FormData) => Promise<void>; wallets: { id: number; name: string; currency?: string }[]; today: string; main?: string }) {
  return (
    <form action={action} className="space-y-3 p-5">
      <div className="grid grid-cols-2 gap-2">
        <label className="flex items-center gap-2 rounded-xl border p-3 text-sm has-[:checked]:border-brand-500 has-[:checked]:bg-brand-50"><input type="radio" name="direction" value="lent" defaultChecked /> <span><b>لي</b> — أقرضت شخصاً</span></label>
        <label className="flex items-center gap-2 rounded-xl border p-3 text-sm has-[:checked]:border-red-400 has-[:checked]:bg-red-50"><input type="radio" name="direction" value="borrowed" /> <span><b>علي</b> — استدنت</span></label>
      </div>
      <input name="person" required placeholder="اسم الشخص" className="input" />
      <div className="grid grid-cols-2 gap-2">
        <input name="amount" required inputMode="decimal" placeholder="المبلغ" className="input font-bold" />
        <input name="phone" placeholder="الهاتف (للتذكير)" className="input" dir="ltr" />
        <div><label className="label">التاريخ</label><input type="date" name="date" defaultValue={today} className="input" /></div>
        <div><label className="label">موعد السداد</label><input type="date" name="due_date" className="input" /></div>
      </div>
      <select name="wallet_id" className="input">
        {wallets.map((w) => <option key={w.id} value={w.id}>المحفظة: {w.name} ({CURRENCIES[w.currency ?? main]?.symbol})</option>)}
        <option value="">دين قديم — لا يؤثر على المحافظ</option>
      </select>
      <select name="currency" defaultValue={main} className="input">
        {Object.entries(CURRENCIES).map(([k, v]) => <option key={k} value={k}>عملة الدين القديم: {v.label}</option>)}
      </select>
      <p className="-mt-2 text-xs text-stone-500">إن اخترت محفظة فالدين بعملتها.</p>
      <input name="note" placeholder="ملاحظة (سبب الدين)" className="input" />
      <SubmitButton className="btn-primary w-full">تسجيل الدين</SubmitButton>
    </form>
  );
}
