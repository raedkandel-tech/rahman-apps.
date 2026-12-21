"use client";
import { useSP } from "@/lib/page";
import { all, getStore } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import { today } from "@/lib/utils";
import PurchaseForm, { type PV } from "./PurchaseForm";

export default function NewPurchase() {
  const searchParams = useSP() as { product?: string; supplier?: string };
  const u = requireUser("purchases");
  const sp = searchParams;
  const variants = all<PV>(`SELECT v.id, p.name, v.size, v.color, v.barcode, v.cost, v.price, v.qty FROM variants v JOIN products p ON p.id = v.product_id
                             WHERE v.store_id = ? AND v.active = 1 ORDER BY p.name, v.color, v.id`, u.store_id);
  const suppliers = all<{ id: number; name: string }>("SELECT id, name FROM suppliers WHERE store_id = ? ORDER BY name", u.store_id);
  const pre = sp.product ? variants.filter((v) => all<{ id: number }>("SELECT id FROM variants WHERE product_id = ?", Number(sp.product)).some((x) => x.id === v.id)).map((v) => v.id) : [];
  return (
    <>
      <PageHeader title="فاتورة شراء جديدة" subtitle="تُضاف الكميات للمخزون، ويُحدَّث متوسط التكلفة، ويُسجَّل المتبقي ديناً للمورد" />
      <PurchaseForm variants={variants} suppliers={suppliers} currency={getStore(u.store_id).currency_symbol} today={today()} preselect={pre} />
    </>
  );
}
