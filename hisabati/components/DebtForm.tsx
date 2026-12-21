import { SubmitButton } from "./client";

export default function DebtForm({ action, wallets, today }: { action: (fd: FormData) => Promise<void>; wallets: { id: number; name: string }[]; today: string }) {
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
        {wallets.map((w) => <option key={w.id} value={w.id}>المحفظة: {w.name}</option>)}
        <option value="">دين قديم — لا يؤثر على المحافظ</option>
      </select>
      <input name="note" placeholder="ملاحظة (سبب الدين)" className="input" />
      <SubmitButton className="btn-primary w-full">تسجيل الدين</SubmitButton>
    </form>
  );
}
