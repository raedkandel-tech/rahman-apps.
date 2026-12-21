"use client";
import { useSP, usePageParams } from "@/lib/page";
import { notFound } from "@/lib/nav";
import { get } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { activeWallets, cats } from "@/lib/data";
import { PageHeader } from "@/components/ui";
import { ConfirmButton } from "@/components/client";
import TxForm from "@/components/TxForm";
import { today } from "@/lib/utils";
import { deleteTx, updateTx } from "../../actions";

export default function EditTx() {
  const searchParams = useSP() as { err?: string };
  const params = usePageParams();
  requireUser();
  const { id } = params;
  const sp = searchParams;
  const t = get<{ id: number; type: string; amount: number; wallet_id: number | null; to_wallet_id: number | null; category_id: number | null; date: string; note: string | null; debt_id: number | null }>("SELECT * FROM transactions WHERE id = ?", Number(id));
  if (!t || t.debt_id) notFound();
  return (
    <div className="mx-auto max-w-lg">
      <PageHeader title="تعديل الحركة" />
      {sp.err && <div className="mb-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{sp.err}</div>}
      <div className="card p-6"><TxForm action={updateTx.bind(null, t.id)} cats={cats()} wallets={activeWallets()} today={today()} init={t} back="/transactions" submit="حفظ التعديل" /></div>
      <form action={deleteTx.bind(null, t.id)} className="mt-4"><input type="hidden" name="back" value="/transactions" /><ConfirmButton message="حذف هذه الحركة؟">حذف الحركة</ConfirmButton></form>
    </div>
  );
}
