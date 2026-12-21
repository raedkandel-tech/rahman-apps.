"use client";
import Sidebar, { type NavItem } from "@/components/Sidebar";
import { can, requireUser, ROLE_LABELS } from "@/lib/auth";
import { getStore } from "@/lib/db";
import { logoutAction } from "@/app/login/actions";


const NAV: (NavItem & { perm: string })[] = [
  { href: "/", label: "اللوحة الرئيسية", icon: "home", group: "عام", perm: "dashboard" },
  { href: "/pos", label: "الكاشير — بيع", icon: "pos", group: "البيع", perm: "pos" },
  { href: "/sales", label: "فواتير البيع", icon: "invoice", group: "البيع", perm: "sales" },
  { href: "/returns", label: "المرتجعات والاستبدال", icon: "undo", group: "البيع", perm: "returns" },
  { href: "/shift", label: "الصندوق والوردية", icon: "drawer", group: "البيع", perm: "pos" },
  { href: "/products", label: "الأصناف والمخزون", icon: "tag", group: "المخزون", perm: "products" },
  { href: "/purchases", label: "المشتريات", icon: "cart", group: "المخزون", perm: "purchases" },
  { href: "/customers", label: "الزبائن والديون", icon: "book", group: "الحسابات", perm: "customers" },
  { href: "/suppliers", label: "الموردون", icon: "truck", group: "الحسابات", perm: "suppliers" },
  { href: "/expenses", label: "المصاريف", icon: "expense", group: "الحسابات", perm: "expenses" },
  { href: "/reports", label: "التقارير والأرباح", icon: "chart", group: "الحسابات", perm: "reports" },
  { href: "/settings", label: "الإعدادات", icon: "settings", group: "النظام", perm: "settings" },
];

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const user = requireUser();
  const s = getStore(user.store_id);
  const items = NAV.filter((n) => can(user, n.perm)).map(({ perm: _p, ...n }) => n);
  return (
    <div className="min-h-screen">
      <Sidebar items={items} academy={s.name} subtitle={s.activity ?? "المحاسبة ونقاط البيع"} user={user.name} roleLabel={ROLE_LABELS[user.role]} logout={logoutAction} />
      <main className="px-4 py-6 sm:px-8 lg:mr-64 lg:py-8">
        <div className="mx-auto max-w-7xl">{children}</div>
      </main>
    </div>
  );
}
