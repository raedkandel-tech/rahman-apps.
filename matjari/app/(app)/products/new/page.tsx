"use client";
import { useSP } from "@/lib/page";
import { all, getStore } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import { COLORS, SIZES_PRESETS } from "@/lib/utils";
import NewProductForm from "./NewProductForm";

export default function NewProductPage() {
  const searchParams = useSP() as Record<string, string | undefined>;
  const u = requireUser("products_edit");
  const cats = all<{ name: string }>("SELECT name FROM categories WHERE store_id = ? ORDER BY name", u.store_id).map((c) => c.name);
  return (
    <>
      <PageHeader title="صنف جديد" subtitle="أدخل الصنف مرة واحدة مع كل مقاساته وألوانه وكمياته" />
      <NewProductForm categories={cats} presets={SIZES_PRESETS} colors={COLORS} currency={getStore(u.store_id).currency_symbol} />
    </>
  );
}
