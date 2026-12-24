"use client";
import { useEffect, useState } from "react";
import { get } from "@/lib/db";
import { currentUser } from "@/lib/auth";
import { cloudSpace } from "@/lib/space";
import { cloudError, createAccount } from "@/lib/cloud";
import { linkTeacher, teacherAccounts, teacherLinks, unlinkTeacher, type TeacherLink } from "@/lib/teacherAccount";
import { waLink } from "@/lib/utils";

const latin = (s: string) => s.toLowerCase().replace(/[^a-z0-9._-]/g, "");
const newPassword = () => {
  const A = "abcdefghjkmnpqrstuvwxyz23456789";
  return [...crypto.getRandomValues(new Uint8Array(8))].map((x) => A[x % A.length]).join("");
};

/** Manager's card: the teacher signs in with his own account (instead of a code). */
export function TeacherAccountCard({ teacherId, name, phone }: { teacherId: number; name: string; phone: string | null }) {
  const space = cloudSpace();
  const [link, setLink] = useState<TeacherLink | null | undefined>(undefined);
  const [accounts, setAccounts] = useState<{ user_id: string; full_name: string; username: string | null }[]>([]);
  const [mode, setMode] = useState<"" | "new" | "old">("");
  const [login, setLogin] = useState("");
  const [pick, setPick] = useState("");
  const [sent, setSent] = useState<{ login: string; password: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const by = currentUser()?.id ?? null;

  const load = async () => {
    if (!space) return;
    try {
      const l = await teacherLinks(space.id);
      setLink(l.find((x) => x.teacher_id === teacherId) ?? null);
    } catch (e) { setErr(cloudError(e)); setLink(null); }
  };
  useEffect(() => { void load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (!space) return null;
  const act = async (f: () => Promise<unknown>) => {
    setBusy(true); setErr("");
    try { await f(); await load(); setMode(""); } catch (e) { setErr(cloudError(e)); } finally { setBusy(false); }
  };
  const url = typeof location !== "undefined" ? `${location.origin}/login/` : "";
  const msg = (l: string, pw?: string) =>
    `السلام عليكم ${name}\nحسابك في ${space.name}:\nاسم الدخول: ${l}${pw ? `\nكلمة المرور: ${pw}` : ""}\nادخل من: ${url}\nتظهر لك حلقاتك وطلابك فقط، وتكتب منها تقارير الحصص. أضف الصفحة إلى الشاشة الرئيسية، ولا تشارك كلمة المرور مع أحد.`;
  const shareId = () => get<{ id: number }>("SELECT id FROM shares WHERE kind = 'teacher' AND ref_id = ? AND active = 1", teacherId)?.id ?? null;

  return (
    <div className="card card-pad space-y-3" data-testid="teacher-account">
      <div>
        <h3 className="font-bold text-brand-900">حساب المعلم (موصى به)</h3>
        <p className="text-xs text-stone-500">يدخل المعلم باسم المستخدم وكلمة المرور (أو بجيميل) من أي جهاز، فتظهر له حلقاته وطلابه في «{space.name}» فقط، وتصل تقاريره إليك تلقائياً.</p>
      </div>
      {link === undefined ? <p className="text-sm text-stone-400">جارٍ التحميل…</p> : link ? (
        <>
          <p className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800" data-testid="teacher-linked">
            مربوط بالحساب: <b>{link.full_name}</b> {link.username && <span dir="ltr">({link.username})</span>}{!link.active && " — الحساب موقوف"}
          </p>
          {sent && (
            <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900" data-testid="teacher-new-pw">
              اسم الدخول: <b dir="ltr">{sent.login}</b> — كلمة المرور: <b dir="ltr">{sent.password}</b><br />
              <span className="text-xs">احفظها أو أرسلها الآن، فلن تظهر مرة أخرى.</span>
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            {waLink(phone, msg(sent?.login ?? link.username ?? "", sent?.password)) && (
              <a href={waLink(phone, msg(sent?.login ?? link.username ?? "", sent?.password))!} target="_blank" rel="noreferrer" className="btn-ghost btn-sm text-emerald-700">إرسال بيانات الدخول عبر واتساب</a>
            )}
            <button className="btn-danger btn-sm" disabled={busy} data-testid="teacher-unlink"
              onClick={() => { if (confirm("فك الربط؟ تُحذف بيانات الحلقات من جوال المعلم عند اتصاله.")) void act(async () => { await unlinkTeacher(teacherId, shareId(), by); setSent(null); }); }}>فك الربط</button>
          </div>
        </>
      ) : (
        <>
          {!mode && (
            <div className="flex flex-wrap gap-2">
              <button className="btn-primary btn-sm" onClick={() => { setMode("new"); setLogin(latin(name.split(" ")[0] ?? "")); }} data-testid="teacher-acc-new">إنشاء حساب له</button>
              <button className="btn-ghost btn-sm" onClick={() => { setMode("old"); void teacherAccounts().then(setAccounts).catch((e) => setErr(cloudError(e))); }} data-testid="teacher-acc-old">ربط بحساب موجود</button>
            </div>
          )}
          {mode === "new" && (
            <form className="space-y-2" onSubmit={(e) => {
              e.preventDefault();
              const l = latin(login);
              if (l.length < 3) return setErr("اسم الدخول بالأحرف الإنجليزية، 3 أحرف على الأقل");
              const pw = newPassword();
              void act(async () => {
                const id = (await createAccount({ login: l, password: pw, full_name: name, roles: ["teacher"], scopes: [] })) as string;
                await linkTeacher(teacherId, name, id, by);
                setSent({ login: l, password: pw });
              });
            }}>
              <label className="block"><span className="label">اسم الدخول (بالإنجليزية)</span>
                <input value={login} onChange={(e) => setLogin(e.target.value)} dir="ltr" className="input" placeholder="ahmad" data-testid="teacher-acc-login" /></label>
              <p className="text-xs text-stone-500">تُصنع كلمة مرور تلقائياً وتظهر لك مرة واحدة لترسلها له.</p>
              <div className="flex gap-2"><button className="btn-primary btn-sm" disabled={busy} data-testid="teacher-acc-create">{busy ? "جارٍ…" : "أنشئ واربط"}</button><button type="button" className="btn-ghost btn-sm" onClick={() => setMode("")}>إلغاء</button></div>
            </form>
          )}
          {mode === "old" && (
            <div className="space-y-2">
              <select value={pick} onChange={(e) => setPick(e.target.value)} className="input" data-testid="teacher-acc-pick">
                <option value="">— اختر حساب معلم —</option>
                {accounts.map((a) => <option key={a.user_id} value={a.user_id}>{a.full_name}{a.username ? ` (${a.username})` : ""}</option>)}
              </select>
              <div className="flex gap-2"><button className="btn-primary btn-sm" disabled={busy || !pick} onClick={() => act(() => linkTeacher(teacherId, name, pick, by))} data-testid="teacher-acc-link">اربط</button><button className="btn-ghost btn-sm" onClick={() => setMode("")}>إلغاء</button></div>
            </div>
          )}
        </>
      )}
      {err && <p className="text-xs text-red-600" data-testid="teacher-acc-err">{err}</p>}
    </div>
  );
}
