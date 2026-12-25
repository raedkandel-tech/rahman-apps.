"use client";
import { useCallback, useEffect, useState } from "react";
import { requireUser, hashPassword } from "@/lib/auth";
import { all, get, run, logActivity } from "@/lib/db";
import {
  CLOUD_ROLE_LABELS, SECTION_LABELS, cloudError, cloudMe, cloudSignIn, createAccount, deleteAccount, isCloudHash,
  loadAccounts, makeCloudHash, setAccountActive, setAccountApps, APP_LABELS, type AppId, setAccountPassword, updateAccount,
  type Account, type Center, type CloudRole, type Scope,
} from "@/lib/cloud";
import { Badge, Field, PageHeader, Section, TableWrap } from "@/components/ui";

const ROLES = Object.keys(CLOUD_ROLE_LABELS) as CloudRole[];
/** WhatsApp number in international form: Syrian 09xxxxxxxx becomes 9639xxxxxxxx */
function normPhone(p: string) {
  let d = (p || "").replace(/[^\d]/g, "").replace(/^00/, "");
  if (/^09\d{8}$/.test(d)) d = "963" + d.slice(1);
  else if (/^9\d{8}$/.test(d)) d = "963" + d;
  return d;
}

type Form = { id?: string; full_name: string; login: string; password: string; phone: string; gender: string; roles: CloudRole[]; scopes: Scope[]; apps: AppId[] };
const EMPTY: Form = { full_name: "", login: "", password: "", phone: "", gender: "", roles: ["teacher"], scopes: [], apps: ["rafiq"] };
const newPassword = () => {
  const d = "23456789", a = "abcdefghjkmnpqrstuvwxyz";
  const r = (s: string) => s[crypto.getRandomValues(new Uint32Array(1))[0] % s.length];
  return Array.from({ length: 4 }, () => r(a)).join("") + Array.from({ length: 4 }, () => r(d)).join("");
};
const scopeKey = (s: Scope) => `${s.center_id}:${s.section}`;

export default function AccountsPage() {
  const me = requireUser("users");
  const [state, setState] = useState<"loading" | "connect" | "ready">("loading");
  const [isFounder, setIsFounder] = useState(false);
  const [myId, setMyId] = useState("");
  const [centers, setCenters] = useState<Center[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [form, setForm] = useState<Form>({ ...EMPTY, password: newPassword() });
  const [msg, setMsg] = useState<{ ok?: string; err?: string }>({});
  const [busy, setBusy] = useState(false);
  const [pw, setPw] = useState<{ id: string; value: string } | null>(null);
  const [sent, setSent] = useState<{ name: string; login: string; password: string; phone: string } | null>(null);

  const reload = useCallback(async () => {
    try {
      const m = await cloudMe();
      if (!m || !m.isManager) { setState("connect"); return; }
      const d = await loadAccounts();
      setCenters(d.centers); setAccounts(d.accounts); setMyId(m.id);
      setIsFounder(!!d.accounts.find((a) => a.id === m.id)?.is_founder);
      setState("ready");
    } catch (e) { setMsg({ err: cloudError(e) }); setState("connect"); }
  }, []);
  useEffect(() => { reload(); }, [reload]);

  const act = async (fn: () => Promise<unknown>, ok: string) => {
    setBusy(true); setMsg({});
    try { await fn(); setMsg({ ok }); await reload(); return true; }
    catch (e) { setMsg({ err: cloudError(e) }); return false; }
    finally { setBusy(false); window.scrollTo({ top: 0, behavior: "smooth" }); }
  };

  // ---------- connect this device's manager account to the school account ----------
  async function connect(fd: FormData) {
    setBusy(true); setMsg({});
    const email = String(fd.get("email") ?? "").trim().toLowerCase();
    const password = String(fd.get("password") ?? "");
    const r = await cloudSignIn(email, password);
    setBusy(false);
    if (!r.ok) { setMsg({ err: r.message }); return; }
    if (!r.isFounder && !r.roles.includes("manager")) { setMsg({ err: "هذا الحساب ليس حساب مدير" }); return; }
    const cur = get<{ password_hash: string }>("SELECT password_hash FROM users WHERE id = ?", me.id);
    if (cur && !isCloudHash(cur.password_hash)) {
      run("UPDATE users SET password_hash = ? WHERE id = ?", makeCloudHash(r.id, r.email, await hashPassword(password)), me.id);
      logActivity(me.id, "ربط الحساب بحساب المدرسة");
    }
    await reload();
  }

  const toggleScope = (s: Scope) => setForm((f) => ({
    ...f, scopes: f.scopes.some((x) => scopeKey(x) === scopeKey(s)) ? f.scopes.filter((x) => scopeKey(x) !== scopeKey(s)) : [...f.scopes, s],
  }));
  const toggleRole = (r: CloudRole) => setForm((f) => ({ ...f, roles: f.roles.includes(r) ? f.roles.filter((x) => x !== r) : [...f.roles, r] }));

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!form.full_name.trim()) return setMsg({ err: "اكتب الاسم" });
    // no role: an account for the other apps only (طلاقة، حساباتي…), outside the academy
    if (!form.roles.length && !form.apps.length) return setMsg({ err: "اختر دوراً في الأكاديمية أو تطبيقاً واحداً على الأقل" });
    const managerOnly = form.roles.length === 1 && form.roles[0] === "manager";
    if (form.roles.length && !form.scopes.length && !managerOnly) return setMsg({ err: "اختر المركز والقسم الذي يعمل فيه" });
    form.phone = normPhone(form.phone);
    if (form.id) {
      const f = { ...form };
      if (await act(async () => { await updateAccount(f.id!, f); await setAccountApps(f.id!, f.apps); }, "تم حفظ التعديلات")) setForm({ ...EMPTY, password: newPassword() });
      return;
    }
    if (!/^[a-z0-9._-]{3,}$/i.test(form.login) && !form.login.includes("@")) return setMsg({ err: "اسم الدخول: أحرف إنجليزية أو أرقام، 3 على الأقل، بدون مسافات" });
    const f = { ...form };
    if (await act(async () => { const id = (await createAccount(f)) as string; await setAccountApps(id, f.apps); }, `تم إنشاء حساب ${f.full_name}`)) {
      setSent({ name: f.full_name, login: f.login.toLowerCase(), password: f.password, phone: f.phone });
      setForm({ ...EMPTY, password: newPassword() });
    }
  }

  const waLink = (s: { name: string; login: string; password?: string; phone: string }) => {
    const url = window.location.origin + "/login/";
    const text = `السلام عليكم ${s.name}\nحسابك في تطبيق أكاديمية الرحمن القرآنية:\nالرابط: ${url}\nاسم المستخدم: ${s.login}` +
      (s.password ? `\nكلمة المرور: ${s.password}` : "") + "\nيرجى عدم مشاركة هذه البيانات مع أحد.";
    const phone = normPhone(s.phone);
    return `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
  };
  const centerName = (id: number) => centers.find((c) => c.id === id)?.name ?? "؟";
  // the academy record each account belongs to (one person = one account)
  const linkedTo = new Map<string, string>([
    ...all<{ c: string; n: string }>("SELECT cloud_id AS c, name AS n FROM students WHERE cloud_id IS NOT NULL").map((r) => [r.c, `الطالب: ${r.n}`] as [string, string]),
    ...all<{ c: string; n: string }>("SELECT cloud_id AS c, name AS n FROM teachers WHERE cloud_id IS NOT NULL").map((r) => [r.c, `المعلم: ${r.n}`] as [string, string]),
  ]);

  if (state === "loading") return <p className="p-6 text-stone-500">جارٍ تحميل حسابات المدرسة…</p>;

  if (state === "connect") return (
    <div className="max-w-md">
      <PageHeader title="حسابات المدرسة" subtitle="ادخل بحساب المؤسس/المدير في المدرسة لإدارة حسابات الموظفين" />
      {msg.err && <p className="mb-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{msg.err}</p>}
      <form action={connect} className="card card-pad space-y-3">
        <Field label="البريد الإلكتروني لحساب المدرسة"><input name="email" type="email" required dir="ltr" className="input" autoComplete="username" /></Field>
        <Field label="كلمة المرور"><input name="password" type="password" required dir="ltr" className="input" autoComplete="current-password" /></Field>
        <button className="btn-primary w-full" disabled={busy}>{busy ? "جارٍ..." : "دخول"}</button>
        <p className="text-xs text-stone-500">بعد الدخول يُربط حسابك على هذا الجهاز بحساب المدرسة، وتصبح كلمة مرورك هنا هي نفسها كلمة مرور حساب المدرسة.</p>
      </form>
    </div>
  );

  return (
    <div>
      <PageHeader title="حسابات المدرسة" subtitle="أنت وحدك تنشئ الحسابات وتعطّلها وتحذفها. كل موظف يرى مركزه وقسمه فقط." />
      <p className="mb-4 rounded-xl bg-sky-50 px-4 py-3 text-sm text-sky-800">لطالب أو معلم موجود في الأكاديمية: افتح ملفه واضغط «إنشاء حساب له» في بطاقة «رفيق الحفظ» — يُسجَّل مرة واحدة ويُربط بملفه تلقائياً.</p>
      {msg.ok && <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">✓ {msg.ok}</div>}
      {msg.err && <div className="mb-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{msg.err}</div>}
      {sent && (
        <div className="mb-5 rounded-xl border border-gold-300 bg-amber-50 p-4 text-sm">
          <p className="mb-2 font-bold text-brand-900">بيانات دخول {sent.name}</p>
          <p>اسم المستخدم: <b dir="ltr">{sent.login}</b></p>
          <p>كلمة المرور: <b dir="ltr">{sent.password}</b></p>
          <div className="mt-3 flex gap-2">
            <a className="btn-primary btn-sm" href={waLink(sent)} target="_blank" rel="noreferrer">إرسال عبر واتساب</a>
            <button className="btn-ghost btn-sm" onClick={() => setSent(null)}>إخفاء</button>
          </div>
        </div>
      )}
      <div className="grid gap-6 lg:grid-cols-3">
        <form onSubmit={save} className="card card-pad space-y-3 self-start">
          <h2 className="font-bold text-brand-900">{form.id ? "تعديل حساب" : "حساب جديد"}</h2>
          <Field label="الاسم الكامل *"><input value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} className="input" required /></Field>
          {!form.id && <>
            <Field label="اسم الدخول (إنجليزي) *"><input value={form.login} onChange={(e) => setForm({ ...form, login: e.target.value.trim() })} dir="ltr" className="input" placeholder="ahmad" required /></Field>
            <Field label="كلمة المرور *">
              <div className="flex gap-2"><input value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} dir="ltr" className="input" minLength={6} required />
                <button type="button" className="btn-ghost btn-sm" onClick={() => setForm({ ...form, password: newPassword() })}>توليد</button></div>
            </Field>
          </>}
          <Field label="رقم واتساب (مع رمز الدولة)"><input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} dir="ltr" className="input" placeholder="963912345678" /></Field>
          <Field label="الجنس"><select value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value })} className="input">
            <option value="">—</option><option value="male">ذكر</option><option value="female">أنثى</option></select></Field>
          <Field label="الأدوار (يمكن اختيار أكثر من دور)">
            <div className="flex flex-wrap gap-3 text-sm">{ROLES.filter((r) => r !== "manager" || isFounder).map((r) => (
              <label key={r} className="flex items-center gap-1.5"><input type="checkbox" checked={form.roles.includes(r)} onChange={() => toggleRole(r)} />{CLOUD_ROLE_LABELS[r]}</label>
            ))}</div>
          </Field>
          <Field label="التطبيقات الأخرى التي يفتحها">
            <div className="flex flex-wrap gap-3 text-sm" data-testid="apps">{(Object.keys(APP_LABELS) as AppId[]).map((k) => (
              <label key={k} className="flex items-center gap-1.5"><input type="checkbox" checked={form.apps.includes(k)} onChange={() => setForm((f) => ({ ...f, apps: f.apps.includes(k) ? f.apps.filter((x) => x !== k) : [...f.apps, k] }))} />{APP_LABELS[k]}</label>
            ))}</div>
            <p className="mt-1 text-xs text-stone-500">الأكاديمية نفسها تُفتح بالأدوار أعلاه. حساب لطلاقة أو حساباتي فقط: أزل كل الأدوار.</p>
          </Field>
          <Field label="المركز والقسم">
            <div className="space-y-1.5 text-sm">{centers.filter((c) => c.active).map((c) => (
              <div key={c.id} className="flex flex-wrap items-center gap-3">
                <span className="min-w-40 font-medium">{c.name}</span>
                {(["male", "female"] as const).filter((s) => (s === "male" ? c.has_male : c.has_female)).map((s) => (
                  <label key={s} className="flex items-center gap-1"><input type="checkbox" checked={form.scopes.some((x) => x.center_id === c.id && x.section === s)} onChange={() => toggleScope({ center_id: c.id, section: s })} />{SECTION_LABELS[s]}</label>
                ))}
              </div>))}
            </div>
          </Field>
          <div className="flex gap-2">
            <button className="btn-primary" disabled={busy}>{busy ? "جارٍ..." : form.id ? "حفظ" : "إنشاء الحساب"}</button>
            {form.id && <button type="button" className="btn-ghost" onClick={() => setForm({ ...EMPTY, password: newPassword() })}>إلغاء</button>}
          </div>
        </form>

        <div className="lg:col-span-2">
          <Section title={`الحسابات (${accounts.length})`}>
            <TableWrap><table className="table">
              <thead><tr><th>الاسم</th><th>الأدوار</th><th>المركز والقسم</th><th>التطبيقات</th><th>الحالة</th><th></th></tr></thead>
              <tbody>{accounts.map((a) => (
                <tr key={a.id}>
                  <td><b>{a.full_name || "—"}</b><div className="text-xs text-stone-400" dir="ltr" style={{ textAlign: "right" }}>{a.username ?? (a.is_founder ? "المؤسس" : "")}</div>{linkedTo.get(a.id) && <div className="text-xs text-emerald-700">مرتبط بـ {linkedTo.get(a.id)}</div>}</td>
                  <td className="text-xs">{a.is_founder ? <Badge tone="gold">المؤسس</Badge> : a.roles.map((r) => CLOUD_ROLE_LABELS[r]).join("، ")}</td>
                  <td className="text-xs">{a.roles.includes("manager") || a.is_founder ? "كل المراكز" : a.scopes.map((s) => `${centerName(s.center_id)} (${SECTION_LABELS[s.section]})`).join("، ") || "—"}</td>
                  <td className="text-xs">{a.is_founder ? "كلها" : a.apps.map((x) => APP_LABELS[x]).join("، ") || "—"}</td>
                  <td>{a.active ? <Badge tone="green">فعّال</Badge> : <Badge tone="red">معطّل</Badge>}</td>
                  <td className="whitespace-nowrap text-left">{(a.is_founder || a.id === myId) && <div className="flex justify-end">
                    <button className="btn-ghost btn-sm" disabled={busy} onClick={() => { setSent(null); setForm({ id: a.id, full_name: a.full_name, login: a.username ?? "", password: "", phone: a.phone ?? "", gender: a.gender ?? "", roles: a.roles.length ? a.roles : ["manager"], scopes: a.scopes, apps: a.apps }); window.scrollTo({ top: 0, behavior: "smooth" }); }}>تعديل اسمي</button>
                  </div>}{!a.is_founder && a.id !== myId && <div className="flex flex-wrap justify-end gap-1">
                    <button className="btn-ghost btn-sm" disabled={busy} onClick={() => { setSent(null); setForm({ id: a.id, full_name: a.full_name, login: a.username ?? "", password: "", phone: a.phone ?? "", gender: a.gender ?? "", roles: a.roles, scopes: a.scopes, apps: a.apps }); window.scrollTo({ top: 0, behavior: "smooth" }); }}>تعديل</button>
                    <button className="btn-ghost btn-sm" disabled={busy} onClick={() => setPw(pw?.id === a.id ? null : { id: a.id, value: newPassword() })}>كلمة مرور</button>
                    {a.phone && <a className="btn-ghost btn-sm" href={waLink({ name: a.full_name, login: a.username ?? "", phone: a.phone })} target="_blank" rel="noreferrer">واتساب</a>}
                    <button className="btn-ghost btn-sm" disabled={busy} onClick={() => act(() => setAccountActive(a.id, !a.active), a.active ? "تم تعطيل الحساب" : "تم تفعيل الحساب")}>{a.active ? "تعطيل" : "تفعيل"}</button>
                    <button className="btn-danger btn-sm" disabled={busy} onClick={() => { if (confirm(`حذف حساب ${a.full_name} نهائياً؟`)) act(() => deleteAccount(a.id), "تم حذف الحساب"); }}>حذف</button>
                  </div>}
                  {pw?.id === a.id && <div className="mt-2 flex items-center justify-end gap-2">
                    <input value={pw.value} onChange={(e) => setPw({ id: a.id, value: e.target.value })} dir="ltr" className="input !w-40" minLength={6} aria-label="كلمة المرور الجديدة" />
                    <button className="btn-primary btn-sm" disabled={busy || pw.value.length < 6} onClick={async () => {
                      const p = pw.value;
                      if (await act(() => setAccountPassword(a.id, p), "تم تغيير كلمة المرور")) { setPw(null); setSent({ name: a.full_name, login: a.username ?? "", password: p, phone: a.phone ?? "" }); }
                    }}>حفظ</button>
                  </div>}</td>
                </tr>))}</tbody>
            </table></TableWrap>
          </Section>
          <p className="mt-3 text-xs text-stone-500">الموظف يفتح رابط التطبيق ويدخل باسم المستخدم وكلمة المرور. الحساب المعطّل لا يستطيع الدخول من أي جهاز متصل بالإنترنت.</p>
        </div>
      </div>
    </div>
  );
}
