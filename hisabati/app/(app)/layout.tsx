"use client";
import Sidebar, { type NavItem } from "@/components/Sidebar";
import { requireUser } from "@/lib/auth";
import { logoutAction } from "@/app/login/actions";


const NAV: NavItem[] = [
  { href: "/", label: "الرئيسية", icon: "home", group: "عام" },
  { href: "/transactions", label: "الحركات اليومية", icon: "invoice", group: "عام" },
  { href: "/wallets", label: "المحافظ والحسابات", icon: "payment", group: "أموالي" },
  { href: "/budget", label: "الميزانية والالتزامات", icon: "report", group: "أموالي" },
  { href: "/debts", label: "الديون (لي وعلي)", icon: "book", group: "أموالي" },
  { href: "/goals", label: "أهداف الادخار", icon: "cert", group: "أموالي" },
  { href: "/reports", label: "التقارير", icon: "chart", group: "تحليل" },
  { href: "/settings", label: "الإعدادات", icon: "settings", group: "النظام" },
];

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const user = requireUser();
  return (
    <div className="min-h-screen">
      <Sidebar items={NAV} academy="حساباتي" subtitle="المحاسبة الشخصية" user={user.name} roleLabel="حسابي الشخصي" logout={logoutAction} />
      <main className="px-4 py-6 sm:px-8 lg:mr-64 lg:py-8">
        <div className="mx-auto max-w-7xl">{children}</div>
      </main>
    </div>
  );
}
