"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { I } from "./icons";
import Logo from "./Logo";

export type NavItem = { href: string; label: string; icon: keyof typeof I; group: string };

export default function Sidebar({
  items,
  academy,
  subtitle,
  user,
  roleLabel,
  logout,
  noMobileMenu = false,
}: {
  items: NavItem[];
  academy: string;
  subtitle: string;
  user: string;
  roleLabel: string;
  logout: () => Promise<void>;
  /** the phone uses a bottom bar instead of the side menu */
  noMobileMenu?: boolean;
}) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const groups = [...new Set(items.map((i) => i.group))];
  const active = (href: string) => (href === "/" ? path === "/" : path === href || path.startsWith(href + "/"));

  return (
    <>
      {/* mobile top bar */}
      <div className="sticky top-0 z-30 flex items-center justify-between bg-brand-900 px-4 py-3 text-white lg:hidden no-print">
        <div className="flex items-center gap-2">
          <Logo size={30} />
          <span className="font-bold">{academy}</span>
        </div>
        {!noMobileMenu && <button onClick={() => setOpen(true)} aria-label="القائمة" className="rounded-lg p-1.5 hover:bg-white/10">
          {I.menu}
        </button>}
      </div>
      {open && <div className="fixed inset-0 z-40 bg-black/40 lg:hidden" onClick={() => setOpen(false)} />}
      <aside
        className={`no-print fixed inset-y-0 right-0 z-50 flex w-64 flex-col bg-brand-900 text-brand-100 transition-transform lg:translate-x-0 ${
          open ? "translate-x-0" : "translate-x-full"
        }`}
      >
        <div className="flex items-center gap-3 border-b border-white/10 px-5 py-5">
          <Logo size={42} />
          <div className="min-w-0">
            <p className="font-display text-lg leading-tight font-bold text-white">{academy}</p>
            <p className="text-[11px] text-gold-300">{subtitle}</p>
          </div>
        </div>
        <nav className="flex-1 overflow-y-auto px-3 py-4">
          {groups.map((g) => (
            <div key={g} className="mb-4">
              <p className="mb-1.5 px-3 text-[11px] font-semibold tracking-wide text-brand-300/80">{g}</p>
              {items
                .filter((i) => i.group === g)
                .map((i) => (
                  <Link
                    key={i.href}
                    href={i.href}
                    onClick={() => setOpen(false)}
                    className={`mb-0.5 flex items-center gap-3 rounded-xl px-3 py-2 text-sm transition ${
                      active(i.href)
                        ? "bg-white/10 font-semibold text-white shadow-[inset_-3px_0_0_var(--color-gold-400)]"
                        : "hover:bg-white/5 hover:text-white"
                    }`}
                  >
                    <span className={active(i.href) ? "text-gold-300" : "text-brand-300"}>{I[i.icon]}</span>
                    {i.label}
                  </Link>
                ))}
            </div>
          ))}
        </nav>
        <div className="border-t border-white/10 p-4">
          <div className="mb-3 flex items-center gap-3">
            <div className="grid h-9 w-9 place-items-center rounded-full bg-gold-400 font-bold text-brand-950">
              {(user.replace(/^(أبو|أم|السيد|السيدة|الأستاذ)\s+/, "").trim().replace(/^ال/, "").charAt(0)) || "؟"}
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-white">{user}</p>
              <p className="text-xs text-brand-300">{roleLabel}</p>
            </div>
          </div>
          <form action={logout}>
            <button className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm text-brand-200 hover:bg-white/5 hover:text-white">
              {I.logout} تسجيل الخروج
            </button>
          </form>
        </div>
      </aside>
    </>
  );
}
