"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { all, logActivity, run } from "@/lib/db";
import { currentUser } from "@/lib/auth";
import { cloud, cloudError, cloudMe, createAccount, loadAccounts, type Account, type Center } from "@/lib/cloud";
import { dateLabel, waLink } from "@/lib/utils";

export const RAFIQ_URL = "https://rahman-apps.raed-kandel.workers.dev/rafiq/";
type Rec = { id: string; title: string; created_at: string; status: string; grade: number | null; comment: string | null; auto_pct: number | null };
const newPassword = () => {
  const d = "23456789", a = "abcdefghjkmnpqrstuvwxyz";
  const r = (s: string) => s[crypto.getRandomValues(new Uint32Array(1))[0] % s.length];
  return Array.from({ length: 4 }, () => r(a)).join("") + Array.from({ length: 4 }, () => r(d)).join("");
};

/**
 * One person, one account: the student (or teacher) record of the academy is linked to his
 * Rafiq account, so he is registered once and his recitations show here.
 */
export function RafiqCard({ kind, refId, name, cloudId, phone, gender }: { kind: "student" | "teacher"; refId: number; name: string; cloudId: string | null; phone: string | null; gender: string | null }) {
  const table = kind === "student" ? "students" : "teachers";
  const [linked, setLinked] = useState(cloudId);
  const [state, setState] = useState<"loading" | "nocloud" | "ready">("loading");
  const [recs, setRecs] = useState<Rec[]>([]);
  const [ayat, setAyat] = useState(0);
  const [reviewed, setReviewed] = useState(0);
  const [centers, setCenters] = useState<Center[]>([]);
  const [free, setFree] = useState<Account[]>([]);
  const [mode, setMode] = useState<"" | "new" | "old">("");
  const [login, setLogin] = useState("");
  const [scope, setScope] = useState("");
  const [pick, setPick] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [made, setMade] = useState<{ login: string; password: string } | null>(null);

  const refresh = useCallback(async () => {
    try {
      const me = await cloudMe();
      if (!me?.isManager) { setState("nocloud"); return; }
      if (linked) {
        if (kind === "student") {
          const since = new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10);
          const [r, d] = await Promise.all([
            cloud().from("recitations").select("id,title,created_at,status,grade,comment,auto_pct").eq("student_id", linked).order("created_at", { ascending: false }).limit(8),
            cloud().from("rafiq_daily").select("ayat").eq("user_id", linked).gte("day", since),
          ]);
          if (r.error) throw r.error;
          setRecs((r.data ?? []) as Rec[]);
          setAyat((d.data ?? []).reduce((a, x) => a + (x.ayat ?? 0), 0));
        } else {
          const since = new Date(Date.now() - 30 * 864e5).toISOString();
          const r = await cloud().from("recitations").select("id", { count: "exact", head: true }).eq("reviewer", linked).gte("reviewed_at", since);
          setReviewed(r.count ?? 0);
        }
      } else {
        const d = await loadAccounts();
        const used = new Set(all<{ c: string }>(`SELECT cloud_id AS c FROM ${table} WHERE cloud_id IS NOT NULL`).map((x) => x.c));
        setFree(d.accounts.filter((a) => a.roles.includes(kind) && !used.has(a.id)));
        setCenters(d.centers.filter((c) => c.active));
        const c = d.centers.find((x) => x.active);
        const sec = gender === "female" ? "female" : "male";
        if (c) setScope(`${c.id}:${c[sec === "female" ? "has_female" : "has_male"] ? sec : c.has_male ? "male" : "female"}`);
      }
      setState("ready");
    } catch (e) {
      setErr(cloudError(e));
      setState("nocloud");
    }
  }, [linked, kind, table, gender]);
  useEffect(() => { void refresh(); }, [refresh]);

  const setLink = (id: string | null, what: string) => {
    run(`UPDATE ${table} SET cloud_id = ? WHERE id = ?`, id, refId);
    logActivity(currentUser()?.id ?? null, `${what}: ${name}`, table, refId);
    setLinked(id);
  };
  async function create() {
    if (!/^[a-z0-9._-]{3,}$/i.test(login)) return setErr("اسم الدخول: أحرف إنجليزية أو أرقام، 3 على الأقل");
    const [cid, section] = scope.split(":");
    if (!cid) return setErr("اختر المركز والقسم");
    setBusy(true); setErr("");
    try {
      const password = newPassword();
      const id = (await createAccount({ login, password, full_name: name, roles: [kind], scopes: [{ center_id: Number(cid), section: section as "male" | "female" }], phone: phone?.replace(/[^\d]/g, "") ?? "", gender: gender ?? "" })) as string;
      setLink(id, "إنشاء حساب رفيق الحفظ");
      setMade({ login: login.toLowerCase(), password });
      setMode("");
    } catch (e) { setErr(cloudError(e)); } finally { setBusy(false); }
  }

  const sent = made && waLink(phone, `السلام عليكم ${name}\nحسابك في تطبيق «رفيق الحفظ» (أكاديمية الرحمن):\nالرابط: ${RAFIQ_URL}\nاسم المستخدم: ${made.login}\nكلمة المرور: ${made.password}\n${kind === "student" ? "سجّل تسميعك وأرسله للشيخ من التطبيق." : "تراجع منه تسميع طلابك."}`);

  return (
    <div className="card card-pad space-y-3" data-testid={`rafiq-${kind}`}>
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-bold text-brand-900">رفيق الحفظ</h3>
        {linked && <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700">مرتبط</span>}
      </div>
      {made && (
        <div className="rounded-xl bg-amber-50 p-3 text-sm">
          <p>اسم المستخدم: <b dir="ltr">{made.login}</b> · كلمة المرور: <b dir="ltr">{made.password}</b></p>
          {sent && <a href={sent} target="_blank" rel="noreferrer" className="btn-ghost btn-sm mt-2 text-emerald-700">إرسال عبر واتساب</a>}
        </div>
      )}
      {state === "loading" && <p className="text-xs text-stone-500">جارٍ الاتصال…</p>}
      {state === "nocloud" && (
        <p className="text-xs text-stone-500">
          {linked ? "هذا السجل مرتبط بحساب في رفيق الحفظ. " : ""}لعرض التسميعات أو إنشاء حساب ادخل بحساب المدرسة من صفحة <Link href="/accounts" className="link">حسابات المدرسة</Link> (يحتاج إنترنت).
          {err && <span className="block text-red-600">{err}</span>}
        </p>
      )}
      {state === "ready" && linked && kind === "student" && (
        <>
          <p className="text-sm">آيات سمّعها في التطبيق آخر 30 يوماً: <b className="text-brand-700">{ayat}</b></p>
          {recs.length === 0 ? <p className="text-xs text-stone-500">لم يرسل تسميعاً للشيخ بعد.</p> : (
            <ul className="divide-y divide-stone-100 text-sm" data-testid="rafiq-recs">{recs.map((r) => (
              <li key={r.id} className="py-2">
                <div className="flex justify-between gap-2"><b>{r.title}</b><span className="text-xs text-stone-400">{dateLabel(r.created_at.slice(0, 10))}</span></div>
                <p className="text-xs text-stone-500">
                  {r.status === "reviewed" ? <>راجعه الشيخ{r.grade != null ? ` · الدرجة ${r.grade}` : ""}{r.comment ? ` · «${r.comment}»` : ""}</> : "بانتظار مراجعة الشيخ"}
                  {r.auto_pct != null ? ` · تقدير التطبيق ${r.auto_pct}%` : ""}
                </p>
              </li>))}</ul>
          )}
        </>
      )}
      {state === "ready" && linked && kind === "teacher" && <p className="text-sm">تسميعات راجعها آخر 30 يوماً: <b className="text-brand-700">{reviewed}</b></p>}
      {state === "ready" && linked && (
        <button className="text-xs text-stone-500 underline" onClick={() => { if (confirm("إلغاء الربط بحساب رفيق الحفظ؟ (الحساب نفسه يبقى)")) setLink(null, "إلغاء ربط حساب رفيق الحفظ"); }}>إلغاء الربط</button>
      )}
      {state === "ready" && !linked && (
        <>
          <p className="text-xs text-stone-500">{kind === "student" ? "اربطه بحسابه في رفيق الحفظ ليظهر هنا تسميعه وملاحظات الشيخ، بلا تسجيل مرتين." : "اربطه بحسابه في رفيق الحفظ (لمراجعة تسميع الطلاب)."}</p>
          <div className="flex flex-wrap gap-2">
            <button className="btn-primary btn-sm" onClick={() => setMode("new")} data-testid="rafiq-new">إنشاء حساب له</button>
            {free.length > 0 && <button className="btn-ghost btn-sm" onClick={() => setMode("old")}>ربط بحساب موجود</button>}
          </div>
          {mode === "new" && (
            <div className="space-y-2 rounded-xl bg-paper p-3">
              <input value={login} onChange={(e) => setLogin(e.target.value.trim())} className="input" dir="ltr" placeholder="اسم الدخول بالإنجليزي، مثل ahmad.k" data-testid="rafiq-login" />
              <select value={scope} onChange={(e) => setScope(e.target.value)} className="input">
                {centers.flatMap((c) => (["male", "female"] as const).filter((s) => (s === "male" ? c.has_male : c.has_female)).map((s) => <option key={`${c.id}:${s}`} value={`${c.id}:${s}`}>{c.name} — {s === "male" ? "ذكور" : "إناث"}</option>))}
              </select>
              <button className="btn-primary btn-sm" disabled={busy} onClick={create}>{busy ? "جارٍ…" : "إنشاء وربط"}</button>
            </div>
          )}
          {mode === "old" && (
            <div className="flex gap-2 rounded-xl bg-paper p-3">
              <select value={pick} onChange={(e) => setPick(e.target.value)} className="input"><option value="">— اختر الحساب —</option>{free.map((a) => <option key={a.id} value={a.id}>{a.full_name} ({a.username})</option>)}</select>
              <button className="btn-primary btn-sm" disabled={!pick} onClick={() => { setLink(pick, "ربط بحساب رفيق الحفظ"); setMode(""); }}>ربط</button>
            </div>
          )}
          {err && <p className="text-xs text-red-600">{err}</p>}
        </>
      )}
    </div>
  );
}
