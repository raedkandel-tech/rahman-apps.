"use client";
import Sidebar, { type NavItem } from "@/components/Sidebar";
import { can, requireUser, ROLE_LABELS } from "@/lib/auth";
import { getSettings } from "@/lib/db";
import { logoutAction } from "@/app/login/actions";


const NAV: (NavItem & { perm: string })[] = [
  { href: "/today", label: "اليوم", icon: "exam", group: "عام", perm: "dashboard" },
  { href: "/", label: "اللوحة الرئيسية", icon: "home", group: "عام", perm: "dashboard" },
  { href: "/students", label: "الطلاب", icon: "students", group: "الإدارة", perm: "students" },
  { href: "/circles", label: "الحلقات", icon: "circles", group: "الإدارة", perm: "circles" },
  { href: "/teachers", label: "المعلمون", icon: "teachers", group: "الإدارة", perm: "teachers" },
  { href: "/reports", label: "تقارير الحصص", icon: "report", group: "الإدارة", perm: "reports" },
  { href: "/exams", label: "اختبارات السبر", icon: "exam", group: "الإدارة", perm: "exams" },
  { href: "/certificates", label: "الشهادات", icon: "cert", group: "الإدارة", perm: "certificates" },
  { href: "/invoices", label: "الفواتير", icon: "invoice", group: "المالية", perm: "finance" },
  { href: "/payments", label: "المقبوضات", icon: "payment", group: "المالية", perm: "finance" },
  { href: "/expenses", label: "المصروفات", icon: "expense", group: "المالية", perm: "finance" },
  { href: "/payroll", label: "رواتب المعلمين", icon: "payroll", group: "المالية", perm: "finance" },
  { href: "/finance", label: "التقارير المالية", icon: "chart", group: "المالية", perm: "finance" },
  { href: "/messages", label: "رسائل واتساب", icon: "whatsapp", group: "التواصل", perm: "messages" },
  { href: "/site", label: "الموقع وطلبات التسجيل", icon: "home", group: "التواصل", perm: "users" },
  { href: "/centers", label: "التقرير المجمّع", icon: "chart", group: "النظام", perm: "users" },
  { href: "/accounts", label: "حسابات المدرسة", icon: "users", group: "النظام", perm: "users" },
  { href: "/log", label: "سجل العمليات", icon: "report", group: "النظام", perm: "users" },
  { href: "/errors", label: "أخطاء التطبيقات", icon: "report", group: "النظام", perm: "users" },
  { href: "/settings", label: "الإعدادات", icon: "settings", group: "النظام", perm: "settings" },
];

const TEACHER_NAV: NavItem[] = [
  { href: "/today", label: "حصص اليوم", icon: "exam", group: "المعلم" },
  { href: "/students", label: "طلابي", icon: "students", group: "المعلم" },
  { href: "/reports?new=1", label: "اكتب تقريراً", icon: "report", group: "المعلم" },
];

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const user = requireUser();
  const s = getSettings();
  // a short menu for each role: the teacher sees three things, the accountant the money only
  const items: NavItem[] =
    user.role === "teacher" ? TEACHER_NAV
    : user.role === "accountant" ? NAV.filter((n) => n.group === "المالية" || n.href === "/messages").map(({ perm: _p, ...n }) => n)
    : NAV.filter((n) => can(user, n.perm)).map(({ perm: _p, ...n }) => n);
  return (
    <div className="min-h-screen">
      <Sidebar items={items} academy={s.academy_name} user={user.name} roleLabel={ROLE_LABELS[user.role]} logout={logoutAction} manager={user.role === "admin"} />
      <main className="px-4 py-6 sm:px-8 lg:mr-64 lg:py-8">
        <div className="mx-auto max-w-7xl">{children}</div>
      </main>
    </div>
  );
}
