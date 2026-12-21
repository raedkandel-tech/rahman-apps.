export default function BudgetBar({ name, icon, budget, spent, M }: { name: string; icon: string | null; budget: number; spent: number; M: (n: number) => string }) {
  const pct = budget > 0 ? (spent / budget) * 100 : 0;
  const color = pct >= 100 ? "bg-red-500" : pct >= 80 ? "bg-amber-500" : "bg-brand-500";
  return (
    <div>
      <div className="mb-1 flex justify-between text-sm"><span className="font-semibold">{icon} {name}</span><span className="text-stone-500 tabular-nums">{M(spent)} / {M(budget)}</span></div>
      <div className="h-2.5 overflow-hidden rounded-full bg-stone-100"><div className={`h-full rounded-full ${color}`} style={{ width: `${Math.min(100, pct)}%` }} /></div>
      <p className={`mt-0.5 text-xs ${pct >= 100 ? "font-semibold text-red-600" : "text-stone-500"}`}>{pct >= 100 ? `تجاوزت الميزانية بـ ${M(spent - budget)}` : `متبقٍ ${M(budget - spent)} (${Math.round(100 - pct)}٪)`}</p>
    </div>
  );
}
