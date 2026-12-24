"use client";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { ExcelHub } from "@/components/ExcelTools";
import { logoutAction } from "@/app/login/actions";

const LINKS = [
  ["/wallets", "👛", "المحافظ والذهب", "ليرة، دولار، شام كاش، وادخار الذهب بالغرام"],
  ["/categories", "🏷️", "البنود", "أضف بنود الصرف والقبض أو غيّر أسماءها"],
  ["/debts", "🤝", "الديون", "ما لك عند الناس وما عليك"],
  ["/budget", "📋", "الميزانية والالتزامات", "سقف لكل بند، وإيجار وإنترنت شهري"],
  ["/goals", "🎯", "أهداف الادخار", "اجمع لهدف وتابع تقدمك"],
  ["/settings", "⚙️", "الإعدادات", "الدخول بجيميل، النسخ الاحتياطي، العملة الأساسية"],
] as const;

export default function MorePage() {
  requireUser();
  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <h1 className="text-xl font-bold text-brand-900">المزيد</h1>
      <div className="card divide-y divide-stone-100">
        {LINKS.map(([href, icon, title, sub]) => (
          <Link key={href} href={href} className="flex items-center gap-3 px-4 py-4 hover:bg-stone-50">
            <span className="text-2xl">{icon}</span>
            <span className="flex-1"><b className="block text-stone-800">{title}</b><span className="text-xs text-stone-500">{sub}</span></span>
            <span className="text-stone-300">‹</span>
          </Link>
        ))}
      </div>
      <ExcelHub />
      <form action={logoutAction}><button className="w-full rounded-xl py-3 text-sm text-red-600 hover:bg-red-50">تسجيل الخروج</button></form>
    </div>
  );
}
