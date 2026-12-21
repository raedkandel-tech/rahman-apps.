"use client";
import { useSP, usePageParams } from "@/lib/page";
import { notFound } from "@/lib/nav";
import { all, currency, debts } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { activeWallets } from "@/lib/data";
import { Badge, Flash, PageHeader, Section, Stat } from "@/components/ui";
import { ConfirmButton, SubmitButton } from "@/components/client";
import { I } from "@/components/icons";
import { dateLabel, money, today, waLink } from "@/lib/utils";
import { deleteTx } from "../../actions";
import { debtMove, deleteDebt, updateDebt } from "../actions";

export default function DebtPage() {
  const searchParams = useSP() as { ok?: string; err?: string };
  const params = usePageParams();
  const u = requireUser();
  const { id } = params;
  const sp = searchParams;
  const { symbol, decimals } = currency();
  const M = (n: number) => money(n, symbol, decimals);
  const d = debts("d.id = ?", Number(id))[0];
  if (!d) notFound();
  const moves = all<{ id: number; date: string; type: string; amount: number; note: string | null; wallet: string | null }>(
    "SELECT t.id, t.date, t.type, t.amount, t.note, w.name AS wallet FROM transactions t LEFT JOIN wallets w ON w.id = t.wallet_id WHERE t.debt_id = ? ORDER BY t.date, t.id", d.id);
  const wallets = activeWallets();
  const lent = d.direction === "lent";
  const wa = lent && !d.closed ? waLink(d.phone, `مرحباً ${d.person}، أرجو تذكيرك بلطف بالمبلغ المتبقي ${M(d.remaining)}${d.due_date ? ` (موعد السداد ${dateLabel(d.due_date)})` : ""}. شكراً لك 🌷 — ${u.name}`) : null;
  return (
    <>
      <PageHeader title={`${lent ? "لي عند" : "علي لـ"} ${d.person}`} subtitle={d.note ?? undefined}
        actions={<>{wa && <a href={wa} target="_blank" className="btn-ghost">{I.whatsapp} تذكير واتساب</a>}{d.closed ? <Badge tone="green">مسدد بالكامل</Badge> : null}</>} />
      <Flash msg={sp.ok} />
      {sp.err && <div className="mb-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{sp.err}</div>}
      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        <Stat label="أصل الدين" value={M(d.total)} />
        <Stat label="المسدد" value={M(d.paid)} tone="blue" />
        <Stat label="المتبقي" value={M(d.remaining)} tone={lent ? "brand" : "red"} hint={d.due_date ? `موعد السداد ${dateLabel(d.due_date)}` : undefined} />
      </div>
      <div className="grid gap-5 xl:grid-cols-[1fr_340px]">
        <Section title="الحركات">
          <table className="table">
            <thead><tr><th>التاريخ</th><th>الحركة</th><th>المبلغ</th><th>المحفظة</th><th></th></tr></thead>
            <tbody>{moves.map((m, i) => {
              const isPrincipal = (m.type === "debt_out") === lent;
              return (
                <tr key={m.id}><td>{dateLabel(m.date)}</td><td>{isPrincipal ? (i === 0 ? "الدين الأصلي" : "مبلغ إضافي") : "تسديد"}{m.note && <span className="block text-xs text-stone-500">{m.note}</span>}</td>
                  <td className={`font-bold ${isPrincipal ? "" : "text-emerald-700"}`}>{M(m.amount)}</td><td className="text-stone-500">{m.wallet ?? "—"}</td>
                  <td>{moves.length > 1 && <form action={deleteTx.bind(null, m.id)}><ConfirmButton className="text-xs text-red-500" message="حذف هذه الحركة؟">حذف</ConfirmButton></form>}</td></tr>
              );
            })}</tbody>
          </table>
        </Section>
        <div className="space-y-5">
          <Section title={lent ? "استلمت دفعة" : "سددت دفعة"}>
            <form action={debtMove.bind(null, d.id)} className="space-y-3 p-5">
              <input type="hidden" name="kind" value="pay" />
              <input name="amount" required inputMode="decimal" placeholder={`المتبقي ${Math.round(d.remaining)}`} className="input text-lg font-bold" />
              <select name="wallet_id" className="input">{wallets.map((w) => <option key={w.id} value={w.id}>{lent ? "إلى" : "من"}: {w.name}</option>)}<option value="">بدون محفظة</option></select>
              <input type="date" name="date" defaultValue={today()} className="input" />
              <SubmitButton className="btn-primary w-full">تسجيل التسديد</SubmitButton>
            </form>
          </Section>
          <Section title="إضافة مبلغ على نفس الدين">
            <form action={debtMove.bind(null, d.id)} className="space-y-3 p-5">
              <input type="hidden" name="kind" value="more" />
              <input name="amount" required inputMode="decimal" placeholder="المبلغ" className="input" />
              <select name="wallet_id" className="input">{wallets.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}<option value="">بدون محفظة</option></select>
              <input name="note" placeholder="ملاحظة" className="input" />
              <SubmitButton className="btn-ghost w-full">إضافة</SubmitButton>
            </form>
          </Section>
          <Section title="بيانات الدين">
            <form action={updateDebt.bind(null, d.id)} className="space-y-3 p-5 text-sm">
              <input name="person" defaultValue={d.person} className="input" />
              <input name="phone" defaultValue={d.phone ?? ""} placeholder="الهاتف" className="input" dir="ltr" />
              <input type="date" name="due_date" defaultValue={d.due_date ?? ""} className="input" />
              <input name="note" defaultValue={d.note ?? ""} placeholder="ملاحظة" className="input" />
              <label className="flex items-center gap-2"><input type="checkbox" name="closed" defaultChecked={!!d.closed} /> مسدد / مغلق</label>
              <SubmitButton className="btn-ghost w-full">حفظ</SubmitButton>
            </form>
            <form action={deleteDebt.bind(null, d.id)} className="px-5 pb-5"><ConfirmButton message="حذف الدين وكل حركاته؟">حذف الدين</ConfirmButton></form>
          </Section>
        </div>
      </div>
    </>
  );
}
