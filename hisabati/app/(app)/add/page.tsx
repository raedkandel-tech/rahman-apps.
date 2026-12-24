"use client";
import { useSP } from "@/lib/page";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { activeWallets, cats } from "@/lib/data";
import TxForm from "@/components/TxForm";
import { today } from "@/lib/utils";
import { addTx } from "../actions";

/** Recording a movement: one screen, big amount, tap a tile, save. */
export default function AddPage() {
  const sp = useSP() as { type?: string; err?: string };
  requireUser();
  const type = ["income", "transfer"].includes(sp.type ?? "") ? sp.type : "expense";
  return (
    <div className="mx-auto max-w-lg">
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-xl font-bold text-brand-900">{type === "income" ? "قبضت مبلغاً" : type === "transfer" ? "تحويل" : "صرفت مبلغاً"}</h1>
        <Link href="/" className="text-sm text-stone-500">إلغاء</Link>
      </div>
      {sp.err && <div className="mb-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{sp.err}</div>}
      <div className="card p-5"><TxForm key={type} action={addTx} cats={cats()} wallets={activeWallets()} today={today()} init={{ type }} back="/" /></div>
    </div>
  );
}
