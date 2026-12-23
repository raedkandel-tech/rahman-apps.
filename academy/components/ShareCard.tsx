"use client";
import { useState } from "react";
import { get } from "@/lib/db";
import { currentUser } from "@/lib/auth";
import { createShare, prettyCode, shareLink, stopShare, type Share } from "@/lib/share";
import { waLink } from "@/lib/utils";

/** Manager's card: make / send / stop the teacher's device code or the parents' link. */
export function ShareCard({ kind, refId, name, phone }: { kind: "teacher" | "parent"; refId: number; name: string; phone: string | null }) {
  const load = () => get<Share>("SELECT * FROM shares WHERE kind = ? AND ref_id = ? AND active = 1", kind, refId) ?? null;
  const [s, setS] = useState<Share | null>(load);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [copied, setCopied] = useState(false);
  const t = kind === "teacher";
  const act = async (f: () => Promise<unknown>) => {
    setBusy(true); setErr("");
    try { await f(); setS(load()); } catch (e) { setErr(String((e as Error)?.message ?? e)); } finally { setBusy(false); }
  };
  const link = s ? shareLink(s) : "";
  const msg = t
    ? `السلام عليكم ${name}\nهذا رابط جهازك في أكاديمية الرحمن: تظهر فيه حلقاتك وطلابك فقط، وتكتب منه تقارير الحصص.\n${link}\nافتحه على جوالك ثم أضفه إلى الشاشة الرئيسية. لا تشاركه مع أحد.`
    : `السلام عليكم ورحمة الله\nهذا رابط متابعة الطالب/ة ${name} في أكاديمية الرحمن: الحضور والحفظ والتقرير الشهري.\n${link}\nالرابط خاص بكم، يرجى عدم مشاركته.`;
  const wa = waLink(phone, msg);
  return (
    <div className="card card-pad space-y-3" data-testid={`share-${kind}`}>
      <div>
        <h3 className="font-bold text-brand-900">{t ? "جهاز المعلم" : "رابط ولي الأمر"}</h3>
        <p className="text-xs text-stone-500">{t
          ? "رمز خاص بهذا المعلم: يرى على جواله حلقاته وطلابه فقط (بلا هواتف ولا رسوم)، وتصل تقاريره إليك تلقائياً. لا تعطِ المعلمين رمز المزامنة."
          : "صفحة يراها الأهل: الحضور والحفظ والتقرير الشهري لهذا الطالب فقط، وتتحدّث تلقائياً."}</p>
      </div>
      {!s ? (
        <button className="btn-primary btn-sm" disabled={busy} onClick={() => act(() => createShare(kind, refId, currentUser()?.id ?? null))} data-testid={`share-make-${kind}`}>
          {busy ? "جارٍ الإنشاء…" : t ? "إنشاء رمز للمعلم" : "إنشاء رابط لولي الأمر"}
        </button>
      ) : (
        <>
          {t && <p className="rounded-xl bg-paper p-3 text-center font-mono text-lg tracking-wider" dir="ltr" data-testid="share-code">{prettyCode(s.code)}</p>}
          <div className="flex flex-wrap gap-2">
            {wa && <a href={wa} target="_blank" rel="noreferrer" className="btn-ghost btn-sm text-emerald-700">إرسال عبر واتساب</a>}
            <button className="btn-ghost btn-sm" onClick={async () => { await navigator.clipboard?.writeText(link).catch(() => {}); setCopied(true); setTimeout(() => setCopied(false), 1500); }} data-testid="share-copy">{copied ? "نُسخ ✓" : "نسخ الرابط"}</button>
            <a href={link} target="_blank" rel="noreferrer" className="btn-ghost btn-sm" data-testid="share-open">فتح</a>
            <button className="btn-danger btn-sm" disabled={busy} onClick={() => { if (confirm(t ? "إيقاف الرمز؟ تُحذف بيانات الأكاديمية من جوال المعلم عند اتصاله." : "إيقاف الرابط؟ لن يعمل بعد الآن.")) act(() => stopShare(s.id, currentUser()?.id ?? null)); }}>إيقاف</button>
          </div>
          <p className="break-all text-[11px] text-stone-400" dir="ltr" data-testid="share-link">{link}</p>
        </>
      )}
      {err && <p className="text-xs text-red-600">{err}</p>}
    </div>
  );
}
