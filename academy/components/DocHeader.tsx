import Logo from "./Logo";

export default function DocHeader({ s, title, number }: { s: Record<string, string>; title: string; number: string }) {
  return (
    <div className="flex items-start justify-between gap-6 border-b-2 border-brand-800 pb-5">
      <div className="flex items-center gap-3">
        <Logo size={58} />
        <div>
          <p className="font-display text-2xl font-bold text-brand-900">{s.academy_name}</p>
          <p className="text-xs text-stone-500">{s.academy_slogan}</p>
          <p className="mt-1 text-xs text-stone-500" dir="ltr" style={{ textAlign: "right" }}>
            {[s.phone, s.email].filter(Boolean).join("  ·  ")}
          </p>
        </div>
      </div>
      <div className="text-left">
        <p className="text-2xl font-bold text-gold-600">{title}</p>
        <p className="mt-1 font-mono text-sm text-stone-600" dir="ltr">{number}</p>
      </div>
    </div>
  );
}
