import Link from "next/link";
import type { Tone } from "@/lib/utils";

const TONES: Record<Tone, string> = {
  green: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
  red: "bg-red-50 text-red-700 ring-red-600/20",
  amber: "bg-amber-50 text-amber-800 ring-amber-600/20",
  blue: "bg-sky-50 text-sky-700 ring-sky-600/20",
  gray: "bg-stone-100 text-stone-600 ring-stone-500/20",
  gold: "bg-gold-50 text-gold-600 ring-gold-500/30",
};

export function Badge({ tone = "gray", children }: { tone?: Tone; children: React.ReactNode }) {
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset whitespace-nowrap ${TONES[tone]}`}>
      {children}
    </span>
  );
}

export function StatusBadge({ map, value }: { map: Record<string, { label: string; tone: Tone }>; value: string }) {
  const m = map[value] ?? { label: value, tone: "gray" as Tone };
  return <Badge tone={m.tone}>{m.label}</Badge>;
}

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4 no-print">
      <div>
        <h1 className="text-2xl font-bold text-brand-900">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-stone-500">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Stat({
  label,
  value,
  hint,
  tone = "brand",
  icon,
  href,
}: {
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  tone?: "brand" | "gold" | "red" | "blue";
  icon?: React.ReactNode;
  href?: string;
}) {
  const ring = {
    brand: "bg-brand-50 text-brand-700",
    gold: "bg-gold-50 text-gold-600",
    red: "bg-red-50 text-red-600",
    blue: "bg-sky-50 text-sky-700",
  }[tone];
  const body = (
    <div className="card card-pad flex items-start justify-between gap-3 h-full transition hover:shadow-md">
      <div className="min-w-0">
        <p className="text-xs font-semibold text-stone-500">{label}</p>
        <p className="mt-1.5 text-xl font-bold text-stone-900 tabular-nums sm:text-2xl break-words">{value}</p>
        {hint && <p className="mt-1 text-xs text-stone-500">{hint}</p>}
      </div>
      {icon && <div className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${ring}`}>{icon}</div>}
    </div>
  );
  return href ? <Link href={href}>{body}</Link> : body;
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <div className="py-12 text-center text-sm text-stone-400">{children}</div>;
}

export function Section({
  title,
  actions,
  children,
  className = "",
}: {
  title: React.ReactNode;
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={`card overflow-hidden ${className}`}>
      <div className="flex items-center justify-between gap-3 border-b border-stone-100 px-5 py-3.5">
        <h2 className="font-bold text-brand-900">{title}</h2>
        {actions}
      </div>
      {children}
    </section>
  );
}

export function Field({
  label,
  children,
  className = "",
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={className}>
      <label className="label">{label}</label>
      {children}
    </div>
  );
}

export function Flash({ msg }: { msg?: string }) {
  if (!msg) return null;
  return (
    <div className="mb-5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800 no-print">
      ✓ {msg}
    </div>
  );
}

export function TableWrap({ children }: { children: React.ReactNode }) {
  return <div className="overflow-x-auto">{children}</div>;
}

/** Switch between the two currencies (dollar / Syrian pound) on a report page. */
export function CurTabs({ value, href }: { value: string; href: (c: string) => string }) {
  const opts = [["USD", "دولار $"], ["SYP", "ليرة سورية ل.س"]];
  return (
    <div className="inline-flex rounded-xl bg-stone-100 p-1 text-sm" data-testid="cur-tabs">
      {opts.map(([c, l]) => (
        <Link key={c} href={href(c)} data-testid={`cur-${c}`}
          className={`rounded-lg px-3 py-1.5 font-semibold ${value === c ? "bg-white text-brand-800 shadow-sm" : "text-stone-500"}`}>{l}</Link>
      ))}
    </div>
  );
}

/** Currency picker for forms. */
export function CurSelect({ name = "currency", value }: { name?: string; value?: string | null }) {
  return (
    <select name={name} defaultValue={value === "SYP" ? "SYP" : "USD"} className="input" data-testid={`select-${name}`}>
      <option value="USD">دولار أمريكي ($)</option>
      <option value="SYP">ليرة سورية (ل.س)</option>
    </select>
  );
}
