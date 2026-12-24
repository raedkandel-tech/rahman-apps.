"use client";
import { useSP } from "@/lib/page";
import Link from "next/link";
import { all } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { Flash } from "@/components/ui";
import { SubmitButton } from "@/components/client";
import { addCat, hideCat, renameCat } from "./actions";

const PICK = ["🛒", "🏠", "💡", "🔥", "🚕", "📶", "🎒", "💊", "👕", "🍽️", "🤲", "🎉", "🔧", "👶", "🐑", "📱", "✈️", "💼", "🛠️", "📈", "🎁", "💰", "🏪", "🚗", "☕", "📚"];

/** Spending and income items: add, rename, change the picture, hide. */
export default function CategoriesPage() {
  const sp = useSP() as { type?: string; back?: string; ok?: string; err?: string };
  requireUser();
  const type = sp.type === "income" ? "income" : "expense";
  const back = sp.back ?? "";
  const list = all<{ id: number; name: string; icon: string | null; active: number; n: number }>(
    "SELECT c.*, (SELECT COUNT(*) FROM transactions t WHERE t.category_id = c.id) AS n FROM categories c WHERE c.type = ? ORDER BY c.active DESC, c.id", type);
  const hidden = <><input type="hidden" name="type" value={type} />{back && <input type="hidden" name="back" value={back} />}</>;
  return (
    <div className="mx-auto max-w-lg space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold text-brand-900">البنود</h1>
        {back && <Link href={back} className="text-sm text-stone-500">رجوع</Link>}
      </div>
      <div className="grid grid-cols-2 gap-1 rounded-xl bg-stone-100 p-1">
        <Link href={`/categories?type=expense${back ? `&back=${encodeURIComponent(back)}` : ""}`} className={`rounded-lg py-2 text-center text-sm font-bold ${type === "expense" ? "bg-red-600 text-white" : "text-stone-600"}`}>بنود الصرف</Link>
        <Link href={`/categories?type=income${back ? `&back=${encodeURIComponent(back)}` : ""}`} className={`rounded-lg py-2 text-center text-sm font-bold ${type === "income" ? "bg-emerald-600 text-white" : "text-stone-600"}`}>بنود القبض</Link>
      </div>
      <Flash msg={sp.ok} />
      {sp.err && <div className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{sp.err}</div>}

      <form action={addCat} className="card space-y-3 p-4" data-testid="add-cat">
        {hidden}
        <p className="font-bold text-brand-900">+ بند جديد</p>
        <div className="flex gap-2">
          <input name="icon" maxLength={4} placeholder="🙂" className="input w-16 text-center text-xl" />
          <input name="name" required placeholder={type === "income" ? "مثال: إيجار محل" : "مثال: مصروف الأولاد"} className="input flex-1" />
        </div>
        <div className="flex flex-wrap gap-1 text-xl">{PICK.map((i) => <button key={i} type="button" className="rounded p-1 hover:bg-stone-100" onClick={(e) => { const f = (e.currentTarget.closest("form") as HTMLFormElement).elements.namedItem("icon") as HTMLInputElement; f.value = i; }}>{i}</button>)}</div>
        <SubmitButton className="btn-primary w-full">إضافة</SubmitButton>
      </form>

      <div className="card divide-y divide-stone-100">
        {list.map((c) => (
          <form key={c.id} action={renameCat.bind(null, c.id)} className={`flex items-center gap-2 p-3 ${c.active ? "" : "opacity-40"}`} data-testid="cat-row">
            {hidden}
            <input name="icon" defaultValue={c.icon ?? ""} maxLength={4} className="input w-14 px-1 text-center text-xl" />
            <input name="name" defaultValue={c.name} className="input flex-1" />
            <SubmitButton className="btn-ghost btn-sm">حفظ</SubmitButton>
            <button formAction={hideCat.bind(null, c.id)} className="text-xs text-stone-500 underline">{c.active ? "إخفاء" : "إظهار"}</button>
          </form>
        ))}
      </div>
      <p className="text-xs text-stone-500">البند المخفي لا يظهر عند التسجيل، وتبقى حركاته القديمة كما هي.</p>
    </div>
  );
}
