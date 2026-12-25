"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { requireUser } from "@/lib/auth";
import { cloudError, cloudMe } from "@/lib/cloud";
import {
  PAY_LABELS, PRICE_LABELS, PROGRAM_IDS, regionOf, type PriceKey, STATUS_LABELS, deleteRequest, loadRequests, loadSite, saveSite, setRequest,
  type RequestStatus, type SiteRequest, type SiteSettings,
} from "@/lib/site";
import { Badge, Field, PageHeader, Section, TableWrap } from "@/components/ui";

const SITE_URL = "https://rahman-site.raed-kandel.workers.dev";
const TONE: Record<RequestStatus, "amber" | "blue" | "green" | "gray"> = { new: "amber", contacted: "blue", enrolled: "green", cancelled: "gray" };
const date = (s: string) => new Date(s).toLocaleString("ar", { dateStyle: "medium", timeStyle: "short" });

export default function SitePage() {
  requireUser("users");
  const [state, setState] = useState<"loading" | "connect" | "ready">("loading");
  const [tab, setTab] = useState<"requests" | "settings">("requests");
  const [site, setSite] = useState<SiteSettings | null>(null);
  const [reqs, setReqs] = useState<SiteRequest[]>([]);
  const [filter, setFilter] = useState<RequestStatus | "all">("all");
  const [msg, setMsg] = useState<{ ok?: string; err?: string }>({});
  const [busy, setBusy] = useState(false);

  const reload = useCallback(async () => {
    try {
      const m = await cloudMe();
      if (!m?.isManager) { setState("connect"); return; }
      const [s, r] = await Promise.all([loadSite(), loadRequests()]);
      setSite(s); setReqs(r); setState("ready");
    } catch (e) { setMsg({ err: cloudError(e) }); setState("ready"); }
  }, []);
  useEffect(() => { reload(); }, [reload]);

  const programName = (id: string | null) => (id && site?.programs[id]?.ar) || id || "—";
  const shown = useMemo(() => reqs.filter((r) => filter === "all" || r.status === filter), [reqs, filter]);
  const count = (s: RequestStatus) => reqs.filter((r) => r.status === s).length;

  async function act(fn: () => Promise<unknown>, ok: string) {
    setBusy(true); setMsg({});
    try { await fn(); setMsg({ ok }); await reload(); }
    catch (e) { setMsg({ err: cloudError(e) }); }
    finally { setBusy(false); }
  }

  if (state === "loading") return <p className="p-6 text-stone-500">جارٍ التحميل…</p>;
  if (state === "connect") return (
    <div className="max-w-md">
      <PageHeader title="الموقع وطلبات التسجيل" />
      <p className="card card-pad text-sm">هذه الصفحة تحتاج حساب المدير في المدرسة. افتح <Link href="/accounts" className="link">حسابات المدرسة</Link> وادخل بحسابك مرة واحدة، ثم ارجع إلى هنا.</p>
    </div>
  );

  const set = (patch: Partial<SiteSettings>) => setSite((s) => (s ? { ...s, ...patch } : s));
  const waTo = (r: SiteRequest) => {
    const text = `السلام عليكم، معكم أكاديمية الرحمن القرآنية بخصوص طلب تسجيل ${r.name}`;
    return `https://wa.me/${r.phone}?text=${encodeURIComponent(text)}`;
  };

  return (
    <div>
      <PageHeader title="الموقع وطلبات التسجيل" subtitle={<>ما تغيّره هنا يظهر على <a href={SITE_URL} target="_blank" rel="noreferrer" className="link">موقع الأكاديمية</a> فوراً.</>}
        actions={<div className="flex gap-2">
          <button className={tab === "requests" ? "btn-primary btn-sm" : "btn-ghost btn-sm"} onClick={() => setTab("requests")} data-testid="tab-requests">الطلبات{count("new") ? ` (${count("new")} جديد)` : ""}</button>
          <button className={tab === "settings" ? "btn-primary btn-sm" : "btn-ghost btn-sm"} onClick={() => setTab("settings")} data-testid="tab-settings">إعدادات الموقع</button>
        </div>} />
      {msg.ok && <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">✓ {msg.ok}</div>}
      {msg.err && <div className="mb-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700" data-testid="site-err">{msg.err}</div>}

      {tab === "requests" && (
        <Section title={`طلبات التسجيل من الموقع (${reqs.length})`} actions={
          <select className="input w-auto" value={filter} onChange={(e) => setFilter(e.target.value as RequestStatus | "all")}>
            <option value="all">الكل</option>
            {(Object.keys(STATUS_LABELS) as RequestStatus[]).map((s) => <option key={s} value={s}>{STATUS_LABELS[s]} ({count(s)})</option>)}
          </select>}>
          {!shown.length ? <p className="p-6 text-center text-sm text-stone-500">لا توجد طلبات بعد. كل من يملأ نموذج التسجيل في الموقع يظهر هنا.</p> : (
            <TableWrap>
              <table className="table" data-testid="requests">
                <thead><tr><th>التاريخ</th><th>الطالب</th><th>واتساب</th><th>البلد</th><th>البرنامج</th><th>الخطة</th><th>الدفع</th><th>الحالة</th><th>ملاحظة</th><th></th></tr></thead>
                <tbody>{shown.map((r) => (
                  <tr key={r.id}>
                    <td className="whitespace-nowrap text-xs">{date(r.created_at)}</td>
                    <td><b>{r.name}</b><div className="text-xs text-stone-500">{r.gender === "f" ? "أنثى" : r.gender === "m" ? "ذكر" : ""}{r.age ? ` · ${r.age} سنة` : ""}{r.pref_time ? ` · ${r.pref_time}` : ""}</div>
                      {r.notes && <div className="mt-1 max-w-xs text-xs text-stone-600">«{r.notes}»</div>}</td>
                    <td><a href={waTo(r)} target="_blank" rel="noreferrer" className="link" dir="ltr">+{r.phone}</a>
                      <div><Badge tone={r.phone.startsWith("963") ? "green" : "blue"}>{regionOf(r.phone)}</Badge></div></td>
                    <td>{r.country ?? "—"}</td>
                    <td>{programName(r.program)}</td>
                    <td className="whitespace-nowrap">{r.plan ? `${r.plan} حصة` : "—"}</td>
                    <td>{r.pay_method ? PAY_LABELS[r.pay_method] ?? r.pay_method : "—"}</td>
                    <td>
                      <select className="input w-auto py-1 text-sm" value={r.status} disabled={busy} data-testid="req-status"
                        onChange={(e) => act(() => setRequest(r.id, e.target.value as RequestStatus, r.staff_note ?? ""), "تم تحديث الحالة")}>
                        {(Object.keys(STATUS_LABELS) as RequestStatus[]).map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
                      </select>
                      <div className="mt-1"><Badge tone={TONE[r.status]}>{STATUS_LABELS[r.status]}</Badge></div>
                    </td>
                    <td><input className="input min-w-32 py-1 text-sm" defaultValue={r.staff_note ?? ""} placeholder="ملاحظة لك"
                      onBlur={(e) => e.target.value !== (r.staff_note ?? "") && act(() => setRequest(r.id, r.status, e.target.value), "تم حفظ الملاحظة")} /></td>
                    <td><button className="btn-ghost btn-sm text-red-600" disabled={busy} onClick={() => confirm(`حذف طلب ${r.name}؟`) && act(() => deleteRequest(r.id), "تم الحذف")}>حذف</button></td>
                  </tr>))}
                </tbody>
              </table>
            </TableWrap>)}
        </Section>
      )}

      {tab === "settings" && site && (
        <form className="space-y-6" onSubmit={(e) => { e.preventDefault(); act(() => saveSite(site), "تم الحفظ، وظهرت التعديلات على الموقع"); }}>
          <Section title="التواصل والإعلان">
            <div className="grid gap-4 p-5 sm:grid-cols-2">
              <Field label="رقم واتساب (مع رمز الدولة، بلا +)"><input className="input" dir="ltr" value={site.whatsapp} data-testid="set-wa"
                onChange={(e) => set({ whatsapp: e.target.value.replace(/[^\d]/g, "") })} required minLength={8} /></Field>
              <div />
              <Field label="إعلان أعلى الموقع (عربي، اختياري)"><input className="input" value={site.notice.ar} placeholder="مثال: بدأ التسجيل في دورة رمضان" onChange={(e) => set({ notice: { ...site.notice, ar: e.target.value } })} /></Field>
              <Field label="الإعلان بالإنجليزية (اختياري)"><input className="input" dir="ltr" value={site.notice.en} onChange={(e) => set({ notice: { ...site.notice, en: e.target.value } })} /></Field>
            </div>
          </Section>

          <Section title="الأسعار">
            <p className="px-5 pt-4 text-sm text-stone-500">يرى كل زائر جدولاً واحداً حسب مكانه: من في سوريا يرى أسعار سوريا فقط، ومن خارجها يرى أسعار الخارج فقط.</p>
            <div className="grid gap-6 p-5 lg:grid-cols-2">
              {(["world", "syria", "worldAdv", "syriaAdv"] as PriceKey[]).map((key) => {
                const list = site.prices[key];
                const put = (l: typeof list) => set({ prices: { ...site.prices, [key]: l } });
                return (
                  <div key={key} className="space-y-2 rounded-xl border border-stone-200 p-4" data-testid={`prices-${key}`}>
                    <p className="font-bold text-brand-900">{PRICE_LABELS[key]}</p>
                    {list.map((p, i) => (
                      <div key={i} className="flex flex-wrap items-end gap-2">
                        <Field label="حصص في الشهر"><input type="number" min={1} max={60} className="input w-24" value={p.lessons} required
                          onChange={(e) => put(list.map((x, j) => (j === i ? { ...x, lessons: +e.target.value } : x)))} /></Field>
                        <Field label="السعر $"><input type="number" min={0} step="0.5" className="input w-24" value={p.usd} required data-testid="plan-usd"
                          onChange={(e) => put(list.map((x, j) => (j === i ? { ...x, usd: +e.target.value } : x)))} /></Field>
                        <button type="button" className="btn-ghost btn-sm text-red-600" disabled={list.length < 2} onClick={() => put(list.filter((_, j) => j !== i))}>حذف</button>
                      </div>))}
                    <button type="button" className="btn-ghost btn-sm" onClick={() => put([...list, { lessons: 20, usd: list[list.length - 1]?.usd ?? 0 }])}>+ خطة</button>
                  </div>);
              })}
            </div>
          </Section>

          <Section title="طرق الدفع">
            <div className="grid gap-4 p-5 sm:grid-cols-2">
              <Field label="رقم حساب شام كاش (داخل سوريا)"><input className="input" dir="ltr" value={site.shamcash.account} onChange={(e) => set({ shamcash: { ...site.shamcash, account: e.target.value.trim() } })} /></Field>
              <Field label="اسم صاحب حساب شام كاش (اختياري)"><input className="input" value={site.shamcash.name} onChange={(e) => set({ shamcash: { ...site.shamcash, name: e.target.value } })} /></Field>
              <Field label="بريد PayPal (خارج سوريا)"><input className="input" dir="ltr" type="email" value={site.paypal.email} onChange={(e) => set({ paypal: { ...site.paypal, email: e.target.value.trim() } })} /></Field>
              <Field label="اسم رابط PayPal.me (اختياري، أفضل إن وُجد)"><input className="input" dir="ltr" placeholder="مثال: AlRahmanAcademy" value={site.paypal.me}
                onChange={(e) => set({ paypal: { ...site.paypal, me: e.target.value.replace(/^https?:\/\/(www\.)?paypal\.me\//i, "").replace(/[^\w.-]/g, "") } })} /></Field>
              <p className="text-xs text-stone-500 sm:col-span-2">اترك الحقل فارغاً ليختفي طريق الدفع من الموقع.</p>
            </div>
          </Section>

          <Section title="البرامج">
            <div className="divide-y divide-stone-100">
              {PROGRAM_IDS.map((id) => {
                const p = site.programs[id];
                const up = (patch: Partial<typeof p>) => set({ programs: { ...site.programs, [id]: { ...p, ...patch } } });
                return (
                  <div key={id} className="grid gap-3 p-5 sm:grid-cols-2">
                    <label className="flex items-center gap-2 font-bold text-brand-900 sm:col-span-2"><input type="checkbox" checked={p.show} onChange={(e) => up({ show: e.target.checked })} /> يظهر على الموقع</label>
                    <Field label="الاسم بالعربية"><input className="input" value={p.ar} onChange={(e) => up({ ar: e.target.value })} required /></Field>
                    <Field label="الاسم بالإنجليزية"><input className="input" dir="ltr" value={p.en} onChange={(e) => up({ en: e.target.value })} required /></Field>
                    <Field label="الوصف بالعربية"><textarea className="input" rows={2} value={p.dAr} onChange={(e) => up({ dAr: e.target.value })} /></Field>
                    <Field label="الوصف بالإنجليزية"><textarea className="input" dir="ltr" rows={2} value={p.dEn} onChange={(e) => up({ dEn: e.target.value })} /></Field>
                  </div>);
              })}
            </div>
          </Section>

          <div className="sticky bottom-4 flex justify-end"><button className="btn-primary shadow-lg" disabled={busy} data-testid="site-save">{busy ? "جارٍ الحفظ…" : "حفظ ونشر على الموقع"}</button></div>
        </form>
      )}
    </div>
  );
}
