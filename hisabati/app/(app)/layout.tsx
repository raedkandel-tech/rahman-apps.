"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import Sidebar, { type NavItem } from "@/components/Sidebar";
import { requireUser } from "@/lib/auth";
import { logoutAction } from "@/app/login/actions";
import { I as ICONS } from "@/components/icons";

// four places only; the rest lives under «المزيد»
const NAV: NavItem[] = [
  { href: "/", label: "الرئيسية", icon: "home", group: "حساباتي" },
  { href: "/transactions", label: "الحركات", icon: "invoice", group: "حساباتي" },
  { href: "/reports", label: "التقارير", icon: "chart", group: "حساباتي" },
  { href: "/more", label: "المزيد", icon: "menu", group: "حساباتي" },
];
const MORE = ["/more", "/categories", "/wallets", "/debts", "/budget", "/goals", "/settings"];

/** Phone: a bar at the bottom with the four places and a big «+» in the middle. */
function BottomBar() {
  const path = usePathname();
  const on = (href: string) => (href === "/" ? path === "/" : href === "/more" ? MORE.some((p) => path.startsWith(p)) : path.startsWith(href));
  const Item = ({ i }: { i: NavItem }) => (
    <Link href={i.href} className={`flex flex-1 flex-col items-center gap-0.5 py-2 text-[11px] ${on(i.href) ? "font-bold text-brand-800" : "text-stone-500"}`}>
      <span className="[&_svg]:h-5 [&_svg]:w-5">{ICONS[i.icon]}</span>{i.label}
    </Link>
  );
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 flex items-end border-t border-stone-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden print:hidden" data-testid="bottom-bar">
      <Item i={NAV[0]} /><Item i={NAV[1]} />
      <Link href="/add" aria-label="حركة جديدة" className="-mt-5 mx-1 grid h-14 w-14 place-items-center rounded-full bg-brand-700 text-3xl text-white shadow-lg" data-testid="fab">+</Link>
      <Item i={NAV[2]} /><Item i={NAV[3]} />
    </nav>
  );
}
export default function AppLayout({ children }: { children: React.ReactNode }) {
  const user = requireUser();
  return (
    <div className="min-h-screen">
      <Sidebar items={NAV} academy="حساباتي" subtitle="المحاسبة الشخصية" user={user.name} roleLabel="حسابي الشخصي" logout={logoutAction} noMobileMenu />
      <main className="px-4 pt-5 pb-28 sm:px-8 lg:mr-64 lg:py-8">
        <div className="mx-auto max-w-7xl">{children}</div>
      </main>
      <BottomBar />
    </div>
  );
}
