"use client";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { subscribeSync, syncStatus } from "@/lib/sync";
import { cloudProfile, cloudSignIn, loginToEmail } from "@/lib/cloud";
import { cloudSession, cloudSpace, createCenter, deviceHasData, downloadBackup, freeCenters, freeKey, googleLinked, setSection, googleSignIn, leaveCloud, linkGoogle, listBackups, moveToCloud, movedAway, mySpaces, switchTo, type Backup, type Space } from "@/lib/cloudStore";

type Free = import("@/lib/cloudStore").FreeCenter;
type State =
  | { k: "loading" }
  | { k: "signin" }
  | { k: "notmember"; who: string }
  | { k: "linked"; space: Space; who: string; google: string | null; spaces: Space[]; free: Free[]; isManager: boolean }
  | { k: "start"; who: string; isManager: boolean; spaces: Space[]; free: Free[] }
  | { k: "error"; msg: string };

const ago = (t: number) => {
  if (!t) return "—";
  const s = Math.round((Date.now() - t) / 1000);
  return s < 60 ? "الآن" : s < 3600 ? `قبل ${Math.round(s / 60)} دقيقة` : new Date(t).toLocaleString("ar-SY-u-nu-latn");
};

/** «الحفظ على الخادم»: the professional way to keep the academy's data */
export function CloudCard() {
  const [st, setSt] = useState<State>({ k: "loading" });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [login, setLogin] = useState("");
  const [pw, setPw] = useState("");
  const [backups, setBackups] = useState<Backup[] | null>(null);
  const [pick, setPick] = useState("");
  const sync = useSyncExternalStore(subscribeSync, syncStatus, syncStatus);

  const load = useCallback(async () => {
    try {
      const ses = await cloudSession();
      if (!ses) return setSt({ k: "signin" });
      const p = await cloudProfile(ses.user.id, ses.user.email ?? "");
      if (!p.ok) return setSt({ k: "signin" });
      const who = p.name;
      const linked = cloudSpace();
      const spaces = await mySpaces().catch((e) => { throw e; });
      const isManager = p.isFounder || p.roles.includes("manager");
      if (!isManager && !p.roles.includes("admin") && !p.roles.includes("examiner")) return setSt({ k: "notmember", who });
      const free = isManager ? await freeCenters().catch(() => []) : [];
      if (linked && spaces.some((s) => s.id === linked.id))
        return setSt({ k: "linked", space: linked, who, google: await googleLinked().catch(() => null), spaces, free, isManager });
      setSt({ k: "start", who, isManager, spaces, free });
    } catch (e) {
      setSt({ k: "error", msg: String((e as Error)?.message ?? e) });
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const act = async (f: () => Promise<unknown>, ok?: string) => {
    setBusy(true); setMsg(null);
    try { await f(); if (ok) setMsg({ ok: true, text: ok }); await load(); }
    catch (e) { setMsg({ ok: false, text: String((e as Error)?.message ?? e) }); }
    finally { setBusy(false); }
  };

  return (
    <div className="card card-pad space-y-3 border-2 border-brand-200" data-testid="cloud-card">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="font-bold text-brand-900">☁️ حفظ البيانات على الخادم <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs text-emerald-700">موصى به</span></h3>
          <p className="text-xs text-stone-500">كل تعديل يُحفظ تلقائياً خلال ثوانٍ. ضاع الجوال؟ ادخل بحسابك من أي جهاز فتعود البيانات كلها. يعمل بلا إنترنت ويرسل عند عودة الاتصال.</p>
        </div>
      </div>
      {movedAway() && st.k !== "linked" && <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">انتقلت بيانات الأكاديمية إلى الخادم من جهاز آخر. ادخل بحسابك هنا لتنزيلها.</p>}

      {st.k === "loading" && <p className="text-sm text-stone-500">جارٍ الفحص…</p>}
      {st.k === "error" && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700" data-testid="cloud-error">{st.msg}</p>}

      {st.k === "signin" && (
        <div className="space-y-2">
          <p className="text-sm">ادخل بحساب المدرسة (المدير):</p>
          <button type="button" disabled={busy} onClick={() => act(() => googleSignIn("/settings/?cloud=1"))} className="btn-ghost w-full">الدخول بحساب Google</button>
          <div className="grid gap-2 sm:grid-cols-3">
            <input value={login} onChange={(e) => setLogin(e.target.value)} className="input" dir="ltr" placeholder="اسم المستخدم" data-testid="cloud-login" />
            <input value={pw} onChange={(e) => setPw(e.target.value)} type="password" className="input" dir="ltr" placeholder="كلمة المرور" data-testid="cloud-pw" />
            <button disabled={busy || !login || !pw} className="btn-primary" data-testid="cloud-signin"
              onClick={() => act(async () => { const r = await cloudSignIn(loginToEmail(login), pw); if (!r.ok) throw new Error(r.message); setPw(""); })}>دخول</button>
          </div>
        </div>
      )}

      {st.k === "notmember" && <p className="text-sm text-stone-600">أنت داخل باسم {st.who}. حفظ بيانات الأكاديمية للمدير والإداريين فقط.</p>}

      {st.k === "start" && (
        <div className="space-y-3">
          <p className="text-sm">أنت داخل باسم <b>{st.who}</b>.</p>
          {st.spaces.length > 0 && (
            <div className="space-y-2">
              <p className="text-sm font-semibold">مراكز محفوظة على الخادم — اختر ما تريد فتحه على هذا الجهاز:</p>
              <div className="flex flex-wrap gap-2">
                {st.spaces.map((s) => (
                  <button key={s.id} disabled={busy} className="btn-primary btn-sm" data-testid="cloud-download"
                    onClick={() => act(() => switchTo(s))}>{busy ? "جارٍ…" : `نزّل «${s.name}»`}</button>
                ))}
              </div>
              <p className="text-xs text-stone-500">بيانات هذا الجهاز الحالية لا تُحذف، وتُفتح بيانات المركز في مساحة مستقلة.</p>
            </div>
          )}
          {st.isManager && st.free.length > 0 && (
            <div className="space-y-2 rounded-xl bg-paper p-3">
              <p className="text-sm font-semibold">ارفع بيانات هذا الجهاز إلى الخادم كبيانات مركز:</p>
              <div className="flex flex-wrap items-center gap-2">
                <select value={pick} onChange={(e) => setPick(e.target.value)} className="input !w-auto" data-testid="cloud-center">
                  <option value="">اختر المركز…</option>
                  {st.free.map((c) => <option key={freeKey(c)} value={freeKey(c)}>{c.name}</option>)}
                </select>
                <button disabled={busy || !pick} className="btn-primary" data-testid="cloud-move"
                  onClick={() => {
                    const c = st.free.find((x) => freeKey(x) === pick)!;
                    if (confirm(`رفع بيانات هذا الجهاز لتصبح بيانات «${c.name}» على الخادم؟`)) act(() => moveToCloud(c), `تم ✅ بيانات «${c.name}» محفوظة على الخادم الآن`);
                  }}>{busy ? "جارٍ الرفع…" : "ارفع"}</button>
              </div>
              {!deviceHasData() && <p className="text-xs text-stone-500">هذا الجهاز لا يحوي طلاباً بعد، فسيبدأ المركز فارغاً — وهذا مناسب إن كنت ستُدخل البيانات من هنا.</p>}
            </div>
          )}
          {!st.spaces.length && !st.isManager && <p className="text-xs text-stone-500">لا يوجد مركز مسموح لك على الخادم بعد. اطلب من المدير تحديد مركزك في «حسابات المدرسة».</p>}
        </div>
      )}

      {st.k === "linked" && (
        <div className="space-y-3">
          <div className="grid gap-2 text-sm sm:grid-cols-3">
            <div className="rounded-xl bg-paper p-3"><div className="text-xs text-stone-500">الحالة</div>
              <b data-testid="cloud-state" className={sync.state === "ok" ? "text-emerald-700" : sync.state === "offline" ? "text-amber-700" : sync.state === "error" ? "text-red-700" : "text-sky-700"}>
                {sync.state === "ok" ? "محفوظ ✓" : sync.state === "syncing" ? "جارٍ الحفظ…" : sync.state === "offline" ? "بلا إنترنت — يُرسل لاحقاً" : sync.state === "error" ? "خطأ" : "متوقف"}
              </b></div>
            <div className="rounded-xl bg-paper p-3"><div className="text-xs text-stone-500">آخر حفظ</div><b>{ago(sync.last)}</b></div>
            <div className="rounded-xl bg-paper p-3"><div className="text-xs text-stone-500">بانتظار الإرسال</div><b>{sync.pending}</b></div>
          </div>
          {sync.error && sync.state === "error" && <p className="text-xs text-red-600">{sync.error}</p>}
          <p className="text-sm">المركز المفتوح: <b data-testid="cloud-center-name">{st.space.name}</b></p>
          {(st.spaces.length > 1 || (st.isManager && st.free.length > 0)) && (
            <div className="flex flex-wrap items-center gap-2 rounded-xl bg-paper p-3 text-sm">
              {st.spaces.filter((s) => s.id !== st.space.id).map((s) => (
                <button key={s.id} disabled={busy} className="btn-ghost btn-sm" onClick={() => act(() => switchTo(s))}>انتقل إلى «{s.name}»</button>
              ))}
              {st.isManager && st.free.length > 0 && (
                <>
                  <select value={pick} onChange={(e) => setPick(e.target.value)} className="input !w-auto !py-1 text-xs" data-testid="new-center">
                    <option value="">مركز جديد على الخادم…</option>
                    {st.free.map((c) => <option key={freeKey(c)} value={freeKey(c)}>{c.name}</option>)}
                  </select>
                  <button disabled={busy || !pick} className="btn-ghost btn-sm" data-testid="new-center-go"
                    onClick={() => { const c = st.free.find((x) => freeKey(x) === pick)!; if (confirm(`إنشاء «${c.name}» فارغاً على الخادم وفتحه؟`)) act(() => createCenter(c)); }}>أنشئ وافتح</button>
                </>
              )}
            </div>
          )}
          {st.isManager && !st.space.name.includes(" — ") && (
            <details className="rounded-xl bg-paper p-3 text-sm" data-testid="split-box">
              <summary className="cursor-pointer font-semibold text-stone-600">فصل الذكور عن الإناث في هذا المركز</summary>
              <p className="my-2 text-xs text-stone-500">تصبح بيانات هذا المركز لقسم واحد، ثم تُنشئ القسم الآخر من «مركز جديد على الخادم» فيبدأ فارغاً. لا يصل مخزن قسم إلا لمن له صلاحية ذلك القسم (في «حسابات المدرسة»). انقل طلاب القسم الآخر إليه عبر Excel.</p>
              <div className="flex flex-wrap gap-2">
                {(["male", "female"] as const).map((sec) => (
                  <button key={sec} disabled={busy} className="btn-ghost btn-sm" data-testid={`split-${sec}`}
                    onClick={() => { if (confirm(`تخصيص بيانات «${st.space.name}» لقسم ${sec === "male" ? "الذكور" : "الإناث"}؟`)) act(async () => { await setSection(sec); location.reload(); }); }}>
                    هذه البيانات لقسم {sec === "male" ? "الذكور" : "الإناث"}
                  </button>
                ))}
              </div>
            </details>
          )}
          <p className="text-xs text-stone-500">الحساب: {st.who}{st.google ? ` · مربوط بـ Google (${st.google})` : ""}</p>
          <div className="flex flex-wrap gap-2">
            {!st.google && <button disabled={busy} className="btn-ghost btn-sm" onClick={() => act(linkGoogle)} data-testid="link-google">ربط حسابي بـ Google</button>}
            <button disabled={busy} className="btn-ghost btn-sm" onClick={() => act(async () => setBackups(await listBackups()))} data-testid="cloud-backups">النسخ المحفوظة</button>
            <button disabled={busy} className="btn-ghost btn-sm text-stone-500" onClick={() => { if (confirm("فصل هذا الجهاز عن الخادم؟ تبقى البيانات على الخادم، ويتوقف حفظ تعديلات هذا الجهاز.")) { leaveCloud(); void load(); } }}>فصل هذا الجهاز</button>
          </div>
          {backups && (
            <div className="rounded-xl border border-stone-200" data-testid="backup-list">
              {backups.length === 0 ? <p className="p-3 text-xs text-stone-500">لا توجد نسخ بعد.</p> : backups.map((b) => (
                <div key={b.n} className="flex items-center justify-between gap-2 border-b border-stone-100 px-3 py-2 text-xs last:border-0">
                  <span>{new Date(b.at).toLocaleString("ar-SY-u-nu-latn")} · {(b.size / 1024).toFixed(0)} ك.ب{b.by_name ? ` · ${b.by_name}` : ""}</span>
                  <button className="link" onClick={() => act(() => downloadBackup(b.n))}>تحميل</button>
                </div>
              ))}
              <p className="p-3 text-[11px] text-stone-400">يحتفظ الخادم بآخر 30 نسخة كاملة. الملف المحمَّل يُفتح من «النسخ الاحتياطي ← استعادة».</p>
            </div>
          )}
        </div>
      )}
      {msg && <p className={`rounded-xl p-3 text-sm ${msg.ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-700"}`} data-testid="cloud-msg">{msg.text}</p>}
    </div>
  );
}
