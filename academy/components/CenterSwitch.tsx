"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { cloudSpace, knownSpaces, mySpaces, switchTo, type Space } from "@/lib/cloudStore";
import { myTeaching, switchTeaching, teacherByAccount, teachingList, teachingSpace } from "@/lib/teacherAccount";

/** the open center, and a quick way to move to another one (only centers this account may open) */
export default function CenterSwitch({ manager }: { manager: boolean }) {
  if (typeof window !== "undefined" && teacherByAccount()) return <TeacherCenters />;
  return <StaffCenters manager={manager} />;
}

/** a teacher with an account: the centers he teaches in */
function TeacherCenters() {
  const [list, setList] = useState(teachingList);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  useEffect(() => { myTeaching().then(() => setList(teachingList())).catch(() => {}); }, []);
  const curId = teachingSpace();
  const cur = list.find((x) => x.space_id === curId);
  if (!cur) return null;
  const others = list.filter((x) => x.space_id !== curId);
  return (
    <div className="relative mx-3 mt-3" data-testid="center-switch">
      <button type="button" onClick={() => setOpen((o) => !o)} disabled={busy || !others.length}
        className="flex w-full items-center justify-between gap-2 rounded-xl bg-white/10 px-3 py-2 text-right text-sm text-white">
        <span className="min-w-0"><span className="block text-[10px] text-brand-300">المركز</span><b className="block truncate" data-testid="center-current">{cur.center}</b></span>
        {others.length > 0 && <span className="text-xs text-gold-300">{busy ? "…" : "▾"}</span>}
      </button>
      {open && (
        <div className="absolute inset-x-0 z-50 mt-1 overflow-hidden rounded-xl bg-white text-sm text-stone-800 shadow-lg ring-1 ring-stone-200">
          {others.map((s) => (
            <button key={s.space_id} type="button" className="block w-full px-3 py-2 text-right hover:bg-paper" data-testid="center-option"
              onClick={async () => { setBusy(true); setOpen(false); try { await switchTeaching(s.space_id); } catch (e) { alert((e as Error).message); setBusy(false); } }}>
              {s.center}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function StaffCenters({ manager }: { manager: boolean }) {
  const cur = cloudSpace();
  const [list, setList] = useState<Space[]>(() => knownSpaces());
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  useEffect(() => { if (cur) mySpaces().then(setList).catch(() => {}); }, [cur?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!cur) return null;
  const others = list.filter((s) => s.id !== cur.id);
  return (
    <div className="relative mx-3 mt-3" data-testid="center-switch">
      <button type="button" onClick={() => setOpen((o) => !o)} disabled={busy || (!others.length && !manager)}
        className="flex w-full items-center justify-between gap-2 rounded-xl bg-white/10 px-3 py-2 text-right text-sm text-white">
        <span className="min-w-0"><span className="block text-[10px] text-brand-300">المركز</span><b className="block truncate" data-testid="center-current">{cur.name}</b></span>
        {(others.length > 0 || manager) && <span className="text-xs text-gold-300">{busy ? "…" : "▾"}</span>}
      </button>
      {open && (
        <div className="absolute inset-x-0 z-50 mt-1 overflow-hidden rounded-xl bg-white text-sm text-stone-800 shadow-lg ring-1 ring-stone-200">
          {others.map((s) => (
            <button key={s.id} type="button" className="block w-full px-3 py-2 text-right hover:bg-paper" data-testid="center-option"
              onClick={async () => { setBusy(true); setOpen(false); try { await switchTo(s); } catch (e) { alert((e as Error).message); setBusy(false); } }}>
              {s.name}
            </button>
          ))}
          {manager && <Link href="/centers" onClick={() => setOpen(false)} className="block border-t border-stone-100 px-3 py-2 font-semibold text-brand-800 hover:bg-paper">📊 التقرير المجمّع لكل المراكز</Link>}
          {manager && <Link href="/settings" onClick={() => setOpen(false)} className="block px-3 py-2 text-xs text-stone-500 hover:bg-paper">＋ إضافة مركز على الخادم (الإعدادات)</Link>}
        </div>
      )}
    </div>
  );
}
