"use client";
import { useSP } from "@/lib/page";
import { ExcelButton } from "@/components/FileButtons";
import { ExcelBar } from "@/components/ExcelTools";
import Link from "next/link";
import { all, usedCurs } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { cats, txList } from "@/lib/data";
import { Empty, Flash, PageHeader, Section, Stat } from "@/components/ui";
import { AutoSubmitSelect } from "@/components/client";
import TxTable from "@/components/TxTable";
import { I } from "@/components/icons";
import { CURRENCIES, moneyC, monthEnd, monthLabel, shiftMonth, thisMonth } from "@/lib/utils";

export default function TxPage() {
  const searchParams = useSP() as { m?: string; type?: string; cat?: string; w?: string; q?: string; ok?: string; err?: string };
  requireUser();
  const sp = searchParams;
  const m = sp.m || thisMonth();
  const where = ["t.date BETWEEN ? AND ?"];
  const p: (string | number)[] = [`${m}-01`, monthEnd(m)];
  if (sp.type) { where.push(sp.type === "debt" ? "t.type IN ('debt_in','debt_out')" : "t.type = ?"); if (sp.type !== "debt") p.push(sp.type); }
  if (sp.cat) { where.push("t.category_id = ?"); p.push(Number(sp.cat)); }
  if (sp.w) { where.push("(t.wallet_id = ? OR t.to_wallet_id = ?)"); p.push(Number(sp.w), Number(sp.w)); }
  if (sp.q) { where.push("(t.note LIKE ? OR c.name LIKE ?)"); p.push(`%${sp.q}%`, `%${sp.q}%`); }
  const rows = txList(where.join(" AND "), ...p);
  const curs = usedCurs();
  const sums = curs.map((c) => ({ c, inc: rows.filter((r) => r.type === "income" && r.cur === c).reduce((a, r) => a + r.amount, 0), exp: rows.filter((r) => r.type === "expense" && r.cur === c).reduce((a, r) => a + r.amount, 0) }));
  const categories = cats();
  const allW = all<{ id: number; name: string }>("SELECT id, name FROM wallets ORDER BY sort, id");
  const qs = (o: Record<string, string>) => "?" + new URLSearchParams({ ...Object.fromEntries(Object.entries(sp).filter(([k, v]) => v && k !== "ok" && k !== "err")), ...o }).toString();
  return (
    <>
      <PageHeader title="الحركات اليومية" subtitle={monthLabel(m)}
        actions={<>
          <Link href={qs({ m: shiftMonth(m, -1) })} className="btn-ghost">→ الشهر السابق</Link>
          {m < thisMonth() && <Link href={qs({ m: shiftMonth(m, 1) })} className="btn-ghost">الشهر التالي ←</Link>}
          <ExcelButton m={m} label="تقرير الشهر" />
          <ExcelBar ids={["transactions"]} />
          <Link href="/add" className="btn-primary">+ حركة جديدة</Link>
        </>} />
      <Flash msg={sp.ok} />
      {sp.err && <div className="mb-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{sp.err}</div>}
      <div>
        <div className="min-w-0 space-y-4">
          {sums.map((x) => (
            <div key={x.c} className="grid grid-cols-3 gap-3">
              <Stat label={`الدخل${curs.length > 1 ? ` (${CURRENCIES[x.c].label})` : ""}`} value={moneyC(x.inc, x.c)} tone="brand" />
              <Stat label="المصروف" value={moneyC(x.exp, x.c)} tone="red" />
              <Stat label="الفرق" value={moneyC(x.inc - x.exp, x.c)} tone={x.inc - x.exp >= 0 ? "blue" : "red"} />
            </div>
          ))}
          <form className="card flex flex-wrap items-end gap-3 p-4">
            <input type="hidden" name="m" value={m} />
            <div><label className="label">النوع</label><AutoSubmitSelect name="type" defaultValue={sp.type ?? ""} className="input"><option value="">الكل</option><option value="expense">مصاريف</option><option value="income">دخل</option><option value="transfer">تحويلات</option><option value="debt">ديون</option></AutoSubmitSelect></div>
            <div><label className="label">البند</label><AutoSubmitSelect name="cat" defaultValue={sp.cat ?? ""} className="input"><option value="">كل البنود</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.icon} {c.name}</option>)}</AutoSubmitSelect></div>
            <div><label className="label">المحفظة</label><AutoSubmitSelect name="w" defaultValue={sp.w ?? ""} className="input"><option value="">الكل</option>{allW.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</AutoSubmitSelect></div>
            <div className="min-w-40 flex-1"><label className="label">بحث</label><input name="q" defaultValue={sp.q} className="input" placeholder="في الملاحظات" /></div>
            <button className="btn-primary">بحث</button>
          </form>
          <Section title={`الحركات (${rows.length})`}>{rows.length ? <TxTable rows={rows} /> : <Empty>لا توجد حركات</Empty>}</Section>
        </div>
      </div>
    </>
  );
}
