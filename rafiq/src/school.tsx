// «مع شيخي»: the student's school account, recitations sent to the sheikh and his corrections,
// the sheikh's review box, and the leaderboard of the student's circle.
import { useEffect, useMemo, useRef, useState } from "react";
import { Q, ar, ayahIndex, ayahNo, suraLen, suraName, suraOf, words as ayahWords } from "./quran";
import { RULES, type Rule } from "./tajweed";
import { startOfDay, useStore } from "./store";
import { Icon, Sheet, TopBar, fmtMins, go, toast } from "./ui";
import { Empty } from "./mushaf";
import {
  addMark,
  audioUrl,
  deleteRecitation,
  getAutoMarks,
  getMarks,
  leaderboard,
  listRecitations,
  removeMark,
  saveReview,
  sendRecitation,
  signIn,
  signOut,
  syncDaily,
  useMe,
  type MarkRow,
  type Recitation,
} from "./cloud";

const EXTRA_RULES: Record<string, string> = {
  makharij: "مخارج الحروف",
  harakat: "الحركات (تبديل حركة)",
  sifat: "صفات الحروف (تفخيم/ترقيق…)",
  waqf: "الوقف والابتداء",
  madd_tabii: "مدّ طبيعي",
  other: "أخرى",
};
export const ruleName = (r: string | null) => (r ? (RULES as Record<string, { name: string }>)[r]?.name ?? EXTRA_RULES[r] ?? r : "");
const fmtDay = (iso: string) => new Date(iso).toLocaleDateString("ar-SY-u-nu-arab", { day: "numeric", month: "long" });

/** keep the leaderboard numbers of today up to date */
export function useDailySync() {
  const me = useMe();
  const sessions = useStore((s) => s.sessions);
  const pages = useStore((s) => s.pages);
  useEffect(() => {
    if (!me?.student) return;
    const t0 = startOfDay();
    const today = sessions.filter((s) => s.at >= t0);
    const d = new Date(t0);
    const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const tm = setTimeout(
      () =>
        syncDaily(
          day,
          today.reduce((n, s) => n + s.to - s.from + 1, 0),
          today.reduce((n, s) => n + s.secs, 0),
          Object.values(pages).filter((r) => r.last >= t0).length,
        ),
      1500,
    );
    return () => clearTimeout(tm);
  }, [me, sessions, pages]);
}

export function SchoolPage({ view, id }: { view?: string; id?: string }) {
  const me = useMe();
  if (!me) return <LoginView />;
  if (view === "r" && id) return <RecitationView id={id} />;
  if (view === "rec") return <RecordView />;
  if (view === "board") return <BoardView />;
  return <HomeView />;
}

// ---------------- login ----------------
function LoginView() {
  const [login, setLogin] = useState("");
  const [pw, setPw] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <div className="pb-28">
      <TopBar title="مع شيخي" sub="حسابك في مدرسة الرحمن القرآنية" onBack={() => go("#/")} />
      <div className="space-y-4 px-4">
        <div className="pattern-bg rounded-3xl p-5 text-sm leading-7 text-white/90">
          <Icon name="share" className="mb-2 size-8 text-gold-300" />
          أرسل تلاوتك إلى شيخك، فيسمعها ويعلّم على الكلمات أخطاء الحفظ والتجويد، ويكتب لك ملاحظته ودرجتك. وتظهر في لوحة الصدارة مع زملاء حلقتك.
        </div>
        <form
          className="card space-y-3 p-4"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setErr("");
            const r = await signIn(login, pw);
            setBusy(false);
            if (r) setErr(r);
            else toast("أهلاً بك");
          }}
        >
          <label className="block">
            <span className="mb-1 block text-sm font-bold text-stone-600">اسم المستخدم</span>
            <input value={login} onChange={(e) => setLogin(e.target.value)} dir="ltr" autoCapitalize="off" autoCorrect="off" className="w-full rounded-2xl bg-stone-50 px-4 py-3 ring-1 ring-stone-200" data-testid="school-login" required />
          </label>
          <label className="block">
            <span className="mb-1 block text-sm font-bold text-stone-600">كلمة المرور</span>
            <input value={pw} onChange={(e) => setPw(e.target.value)} type="password" dir="ltr" className="w-full rounded-2xl bg-stone-50 px-4 py-3 ring-1 ring-stone-200" data-testid="school-pass" required />
          </label>
          {err && <div className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700" data-testid="school-err">{err}</div>}
          <button className="btn-primary w-full" disabled={busy} data-testid="school-submit">
            {busy ? "جارٍ الدخول…" : "دخول"}
          </button>
          <p className="text-center text-xs text-stone-500">يُعطيك الحساب إداريو المدرسة. لا يوجد تسجيل ذاتي.</p>
        </form>
      </div>
    </div>
  );
}

// ---------------- home: my recitations / review box ----------------
function HomeView() {
  const me = useMe()!;
  const [tab, setTab] = useState<"new" | "reviewed">(me.reviewer ? "new" : "reviewed");
  const [list, setList] = useState<Recitation[] | null>(null);
  const [err, setErr] = useState("");
  const load = () => {
    setList(null);
    setErr("");
    listRecitations()
      .then(setList)
      .catch((e) => setErr(e.message));
  };
  useEffect(load, []);
  const mine = (list ?? []).filter((r) => r.student_id === me.id);
  const others = (list ?? []).filter((r) => r.student_id !== me.id);
  const shown = me.reviewer ? others.filter((r) => r.status === tab) : mine;
  return (
    <div className="pb-28">
      <TopBar
        title="مع شيخي"
        sub={me.name}
        onBack={() => go("#/")}
        right={
          <button
            className="chip bg-white text-stone-600 ring-stone-200"
            onClick={() => {
              if (confirm("الخروج من حساب المدرسة؟")) signOut();
            }}
          >
            خروج
          </button>
        }
      />
      <div className="space-y-4 px-4">
        {me.student && (
          <div className="grid grid-cols-2 gap-3">
            <button className="btn-primary" onClick={() => go("#/school/rec")} data-testid="record-send">
              <Icon name="mic" className="size-5" /> سجّل وأرسل
            </button>
            <button className="btn-soft" onClick={() => go("#/school/board")} data-testid="board">
              <Icon name="star" className="size-5 text-gold-500" /> لوحة الصدارة
            </button>
          </div>
        )}
        {me.student && <p className="text-xs leading-6 text-stone-500">ويمكنك إرسال أي تسميع من صفحة نتيجته بزر «أرسل إلى شيخي».</p>}
        {me.reviewer && (
          <div className="grid grid-cols-2 gap-2 rounded-2xl bg-white p-1 ring-1 ring-stone-200">
            {(
              [
                ["new", `بانتظار المراجعة${list ? ` (${ar(others.filter((r) => r.status === "new").length)})` : ""}`],
                ["reviewed", "تمت مراجعتها"],
              ] as const
            ).map(([k, l]) => (
              <button key={k} onClick={() => setTab(k)} className={`rounded-xl py-2.5 text-sm font-bold ${tab === k ? "bg-brand-700 text-white" : "text-stone-600"}`}>
                {l}
              </button>
            ))}
          </div>
        )}
        {err && (
          <div className="rounded-2xl bg-amber-50 p-3 text-sm text-amber-900 ring-1 ring-amber-200">
            {err}{" "}
            <button className="font-bold underline" onClick={load}>
              إعادة المحاولة
            </button>
          </div>
        )}
        {!list && !err && <div className="py-10 text-center text-sm text-stone-500">جارٍ التحميل…</div>}
        {list && (
          <div className="space-y-2" data-testid="rec-list">
            {shown.length ? shown.map((r) => <RecRow key={r.id} r={r} showName={me.reviewer} />) : <Empty icon="list" text={me.reviewer ? "لا توجد تسميعات هنا." : "لم ترسل أي تسميع بعد."} />}
          </div>
        )}
      </div>
    </div>
  );
}

function RecRow({ r, showName }: { r: Recitation; showName: boolean }) {
  return (
    <button onClick={() => go(`#/school/r/${r.id}`)} className="card flex w-full items-center gap-3 p-3 text-start">
      <span className={`grid size-12 shrink-0 place-items-center rounded-2xl text-sm font-bold ${r.status === "reviewed" ? "bg-brand-600 text-white" : "bg-gold-50 text-gold-700"}`}>{r.status === "reviewed" ? (r.grade !== null ? ar(r.grade) : "✓") : <Icon name="clock" className="size-5" />}</span>
      <div className="min-w-0 flex-1">
        <div className="truncate font-bold">{showName ? `${r.student_name} · ${r.title}` : r.title}</div>
        <div className="text-xs text-stone-500">
          {fmtDay(r.created_at)}
          {r.secs ? ` · ${fmtMins(r.secs)}` : ""}
          {r.status === "reviewed" ? ` · روجعت${r.marks ? ` · ${ar(r.marks)} ملاحظة` : ""}` : " · بانتظار الشيخ"}
        </div>
      </div>
      <Icon name="next" className="size-5 text-stone-300" />
    </button>
  );
}

// ---------------- one recitation: the sheikh marks words ----------------
function RecitationView({ id }: { id: string }) {
  const me = useMe()!;
  const [r, setR] = useState<Recitation | null>(null);
  const [marks, setMarks] = useState<MarkRow[]>([]);
  const [auto, setAuto] = useState<{ ayah: number; i: number; st: string; said?: string }[]>([]);
  const [url, setUrl] = useState("");
  const [err, setErr] = useState("");
  const [sel, setSel] = useState<{ ayah: number; i: number } | null>(null);
  const [grade, setGrade] = useState(90);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    listRecitations()
      .then(async (l) => {
        const x = l.find((y) => y.id === id);
        if (!x) throw new Error("لم يُعثر على هذا التسميع");
        setR(x);
        setGrade(x.grade ?? x.auto_pct ?? 90);
        setComment(x.comment ?? "");
        const [m, a] = await Promise.all([getMarks(id), getAutoMarks(id)]);
        setMarks(m);
        setAuto(a);
        if (x.audio_path) setUrl(await audioUrl(x.audio_path));
      })
      .catch((e) => setErr(e.message));
  }, [id]);
  const canEdit = !!r && me.reviewer && r.student_id !== me.id;
  const ayat = useMemo(() => (r ? Array.from({ length: r.a1 - r.a0 + 1 }, (_, k) => r.a0 + k) : []), [r]);
  if (err) return <ErrorPage text={err} />;
  if (!r) return <div className="py-20 text-center text-sm text-stone-500">جارٍ التحميل…</div>;
  const at = (a: number, i: number) => marks.filter((m) => m.ayah === a && m.word === i);
  const autoAt = (a: number, i: number) => auto.find((m) => m.ayah === a && m.i === i);
  const hifzN = marks.filter((m) => m.kind === "hifz").length;
  const tajN = marks.filter((m) => m.kind === "tajweed").length;
  return (
    <div className="pb-40">
      <TopBar title={r.title} sub={`${canEdit ? r.student_name + " · " : ""}${fmtDay(r.created_at)}`} onBack={() => go("#/school")} />
      <div className="space-y-4 px-4">
        {url && (
          <div className="card p-3">
            <audio src={url} controls className="w-full" data-testid="rec-audio" />
          </div>
        )}
        {r.note && <div className="rounded-2xl bg-sky-50 p-3 text-sm text-sky-900">ملاحظة الطالب: {r.note}</div>}
        {r.status === "reviewed" && !canEdit && (
          <div className="pattern-bg rounded-3xl p-4 text-white" data-testid="review-result">
            <div className="flex items-center justify-between">
              <span className="font-bold">تقييم الشيخ</span>
              {r.grade !== null && <span className="text-2xl font-bold text-gold-300">{ar(r.grade)}٪</span>}
            </div>
            {r.comment && <p className="mt-2 text-sm leading-7 text-white/90">{r.comment}</p>}
            <div className="mt-2 text-xs text-white/70">
              أخطاء الحفظ {ar(hifzN)} · ملاحظات التجويد {ar(tajN)}
            </div>
          </div>
        )}
        {r.status === "new" && !canEdit && <div className="rounded-2xl bg-gold-50 p-3 text-sm text-gold-700">بانتظار مراجعة الشيخ. ستظهر ملاحظاته هنا على الكلمات.</div>}
        {canEdit && <p className="text-xs leading-6 text-stone-500">استمع للتسجيل، واضغط على أي كلمة لتعلّم عليها خطأ حفظ أو ملاحظة تجويد. الكلمات المنقّطة اكتشف التطبيق فيها خطأً آلياً.</p>}

        <article className="mushaf px-4 py-3" data-testid="rec-text">
          <p className="quran text-stone-900">
            {ayat.map((a) => (
              <span key={a}>
                {ayahWords(a).map((w, i) => {
                  const ms = at(a, i);
                  const au = autoAt(a, i);
                  const cls = ms.some((m) => m.kind === "hifz") ? "rounded bg-rose-100 text-rose-700" : ms.length ? "rounded bg-orange-100 text-orange-700" : au ? "underline decoration-dotted decoration-rose-400 underline-offset-8" : "";
                  return (
                    <span key={i} className={`${cls} cursor-pointer`} onClick={() => (canEdit || ms.length || au ? setSel({ ayah: a, i }) : null)} data-word={`${a}:${i}`}>
                      {w}{" "}
                    </span>
                  );
                })}
                <span className="ayah-mark">{"\u06DD" + ar(ayahNo(a))} </span>
              </span>
            ))}
          </p>
        </article>
        <div className="flex flex-wrap gap-3 text-xs text-stone-500">
          <span className="rounded bg-rose-100 px-1 text-rose-700">خطأ حفظ</span>
          <span className="rounded bg-orange-100 px-1 text-orange-700">ملاحظة تجويد</span>
          <span className="underline decoration-dotted decoration-rose-400 underline-offset-4">خطأ اكتشفه التطبيق</span>
        </div>
        {marks.length > 0 && (
          <div className="card divide-y divide-stone-100" data-testid="marks-list">
            {marks.map((m) => (
              <div key={m.id} className="flex items-center gap-2 px-3 py-2 text-sm">
                <span className={`rounded-full px-2 text-xs font-bold ${m.kind === "hifz" ? "bg-rose-100 text-rose-700" : "bg-orange-100 text-orange-700"}`}>{m.kind === "hifz" ? "حفظ" : ruleName(m.rule) || "تجويد"}</span>
                <span className="quran !text-[19px] !leading-normal">{ayahWords(m.ayah)[m.word]}</span>
                <span className="text-xs text-stone-500">آية {ar(ayahNo(m.ayah))}</span>
                {m.comment && <span className="min-w-0 flex-1 truncate text-stone-600">— {m.comment}</span>}
              </div>
            ))}
          </div>
        )}
        {canEdit && (
          <div className="card space-y-3 p-4" data-testid="review-form">
            <div className="flex items-center justify-between">
              <span className="font-bold text-brand-900">الدرجة</span>
              <span className="text-xl font-bold text-brand-700">{ar(grade)}٪</span>
            </div>
            <input type="range" min={0} max={100} value={grade} onChange={(e) => setGrade(+e.target.value)} className="w-full accent-[var(--color-brand-600)]" />
            <textarea value={comment} onChange={(e) => setComment(e.target.value)} rows={3} placeholder="كلمة للطالب (اختياري)" className="w-full rounded-2xl bg-stone-50 px-4 py-3 ring-1 ring-stone-200" data-testid="review-comment" />
            <button
              className="btn-primary w-full"
              disabled={busy}
              data-testid="review-save"
              onClick={async () => {
                setBusy(true);
                try {
                  await saveReview(r.id, grade, comment);
                  toast("حُفظت المراجعة وأُبلغ الطالب");
                  go("#/school");
                } catch (e) {
                  toast((e as Error).message);
                }
                setBusy(false);
              }}
            >
              {r.status === "reviewed" ? "تحديث المراجعة" : "إنهاء المراجعة"}
            </button>
          </div>
        )}
        {!canEdit && r.student_id === me.id && (
          <button
            className="btn-soft w-full text-rose-600"
            onClick={async () => {
              if (!confirm("حذف هذا التسميع وتسجيله نهائياً؟")) return;
              try {
                await deleteRecitation(r);
                go("#/school");
              } catch (e) {
                toast((e as Error).message);
              }
            }}
          >
            حذف التسميع
          </button>
        )}
      </div>
      <WordSheet
        sel={sel}
        onClose={() => setSel(null)}
        marks={sel ? at(sel.ayah, sel.i) : []}
        auto={sel ? autoAt(sel.ayah, sel.i) : undefined}
        canEdit={canEdit}
        onAdd={async (kind, rule, cmt) => {
          if (!sel) return;
          try {
            const m = await addMark({ recitation_id: r.id, ayah: sel.ayah, word: sel.i, kind, rule, comment: cmt || null });
            setMarks((x) => [...x, m]);
            setSel(null);
          } catch (e) {
            toast((e as Error).message);
          }
        }}
        onRemove={async (mid) => {
          try {
            await removeMark(mid);
            setMarks((x) => x.filter((m) => m.id !== mid));
          } catch (e) {
            toast((e as Error).message);
          }
        }}
      />
    </div>
  );
}

function WordSheet({
  sel,
  onClose,
  marks,
  auto,
  canEdit,
  onAdd,
  onRemove,
}: {
  sel: { ayah: number; i: number } | null;
  onClose: () => void;
  marks: MarkRow[];
  auto?: { st: string; said?: string };
  canEdit: boolean;
  onAdd: (kind: "hifz" | "tajweed", rule: string | null, comment: string) => void;
  onRemove: (id: number) => void;
}) {
  const [kind, setKind] = useState<"hifz" | "tajweed">("tajweed");
  const [rule, setRule] = useState("ikhfa");
  const [cmt, setCmt] = useState("");
  useEffect(() => setCmt(""), [sel]);
  const word = sel ? ayahWords(sel.ayah)[sel.i] : "";
  return (
    <Sheet open={!!sel} onClose={onClose} title={sel ? `الآية ${ar(ayahNo(sel.ayah))}` : ""}>
      {sel && (
        <div className="space-y-3">
          <p className="quran !text-center !text-[34px]">{word}</p>
          {auto && <div className="rounded-xl bg-stone-50 p-2 text-center text-xs text-stone-600">اكتشف التطبيق: {auto.st === "skip" ? "كلمة متروكة" : auto.st === "hint" ? "استعان بتلميح" : "خطأ"}{auto.said ? ` (سمع «${auto.said}»)` : ""}</div>}
          {marks.map((m) => (
            <div key={m.id} className="flex items-center gap-2 rounded-xl bg-stone-50 p-2 text-sm">
              <span className={`rounded-full px-2 text-xs font-bold ${m.kind === "hifz" ? "bg-rose-100 text-rose-700" : "bg-orange-100 text-orange-700"}`}>{m.kind === "hifz" ? "خطأ حفظ" : ruleName(m.rule)}</span>
              <span className="min-w-0 flex-1">{m.comment}</span>
              {canEdit && (
                <button className="text-xs font-bold text-rose-600" onClick={() => onRemove(m.id)}>
                  حذف
                </button>
              )}
            </div>
          ))}
          {canEdit && (
            <div className="space-y-3 border-t border-stone-100 pt-3">
              <div className="grid grid-cols-2 gap-2 rounded-2xl bg-white p-1 ring-1 ring-stone-200">
                <button onClick={() => setKind("hifz")} className={`rounded-xl py-2 text-sm font-bold ${kind === "hifz" ? "bg-rose-600 text-white" : "text-stone-600"}`} data-testid="kind-hifz">
                  خطأ حفظ
                </button>
                <button onClick={() => setKind("tajweed")} className={`rounded-xl py-2 text-sm font-bold ${kind === "tajweed" ? "bg-orange-500 text-white" : "text-stone-600"}`} data-testid="kind-tajweed">
                  ملاحظة تجويد
                </button>
              </div>
              {kind === "tajweed" && (
                <select value={rule} onChange={(e) => setRule(e.target.value)} className="w-full rounded-2xl bg-stone-50 px-4 py-3 ring-1 ring-stone-200" data-testid="rule-select">
                  {(Object.keys(RULES) as Rule[]).map((k) => (
                    <option key={k} value={k}>
                      {RULES[k].name}
                    </option>
                  ))}
                  {Object.entries(EXTRA_RULES).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              )}
              <input value={cmt} onChange={(e) => setCmt(e.target.value)} placeholder="تعليق قصير (اختياري)" className="w-full rounded-2xl bg-stone-50 px-4 py-3 ring-1 ring-stone-200" data-testid="mark-comment" />
              <button className="btn-primary w-full" onClick={() => onAdd(kind, kind === "tajweed" ? rule : null, cmt)} data-testid="mark-add">
                أضف الملاحظة
              </button>
            </div>
          )}
        </div>
      )}
    </Sheet>
  );
}

// ---------------- record a recitation for the sheikh (any phone, no speech engine needed) ----------------
function RecordView() {
  const [sura, setSura] = useState(0);
  const [from, setFrom] = useState(1);
  const [to, setTo] = useState(7);
  const [state, setStateR] = useState<"idle" | "rec" | "done" | "sending">("idle");
  const [blob, setBlob] = useState<Blob | null>(null);
  const [secs, setSecs] = useState(0);
  const [note, setNote] = useState("");
  const rec = useRef<MediaRecorder | null>(null);
  const t0 = useRef(0);
  const url = useMemo(() => (blob ? URL.createObjectURL(blob) : ""), [blob]);
  useEffect(() => {
    if (state !== "rec") return;
    const t = setInterval(() => setSecs(Math.round((Date.now() - t0.current) / 1000)), 500);
    return () => clearInterval(t);
  }, [state]);
  useEffect(() => () => rec.current?.stream.getTracks().forEach((t) => t.stop()), []);
  const n = suraLen(sura);
  const start = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      const type = ["audio/webm;codecs=opus", "audio/mp4", "audio/webm"].find((t) => MediaRecorder.isTypeSupported?.(t));
      const r = new MediaRecorder(stream, type ? { mimeType: type, audioBitsPerSecond: 48000 } : undefined);
      const parts: Blob[] = [];
      r.ondataavailable = (e) => e.data.size && parts.push(e.data);
      r.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        setBlob(new Blob(parts, { type: (r.mimeType || "audio/webm").split(";")[0] }));
        setStateR("done");
      };
      rec.current = r;
      t0.current = Date.now();
      setSecs(0);
      r.start(1000);
      setStateR("rec");
    } catch {
      toast("لم يُسمح باستخدام الميكروفون");
    }
  };
  const send = async () => {
    if (!blob) return;
    setStateR("sending");
    try {
      const a0 = ayahIndex(sura, from);
      const a1 = ayahIndex(sura, Math.max(from, to));
      await sendRecitation({ a0, a1, title: `${suraName(sura)} ${ar(from)}–${ar(Math.max(from, to))}`, audio: blob, secs, note });
      toast("أُرسل التسميع إلى شيخك");
      go("#/school");
    } catch (e) {
      toast((e as Error).message);
      setStateR("done");
    }
  };
  return (
    <div className="pb-28">
      <TopBar title="سجّل وأرسل لشيخك" onBack={() => go("#/school")} />
      <div className="space-y-4 px-4">
        <div className="card space-y-3 p-4">
          <select
            value={sura}
            onChange={(e) => {
              const s = +e.target.value;
              setSura(s);
              setFrom(1);
              setTo(Math.min(suraLen(s), 10));
            }}
            disabled={state !== "idle"}
            className="w-full rounded-2xl bg-stone-50 px-4 py-3 font-bold ring-1 ring-stone-200"
          >
            {Q().suras.map((s, i) => (
              <option key={i} value={i}>
                {ar(i + 1)}. سورة {s[0]}
              </option>
            ))}
          </select>
          <div className="grid grid-cols-2 gap-3">
            <label className="text-sm font-bold text-stone-600">
              من الآية
              <input type="number" min={1} max={n} value={from} disabled={state !== "idle"} onChange={(e) => setFrom(Math.max(1, Math.min(n, +e.target.value || 1)))} className="mt-1 w-full rounded-2xl bg-stone-50 px-4 py-3 ring-1 ring-stone-200" />
            </label>
            <label className="text-sm font-bold text-stone-600">
              إلى الآية
              <input type="number" min={from} max={n} value={to} disabled={state !== "idle"} onChange={(e) => setTo(Math.max(1, Math.min(n, +e.target.value || 1)))} className="mt-1 w-full rounded-2xl bg-stone-50 px-4 py-3 ring-1 ring-stone-200" />
            </label>
          </div>
        </div>
        <div className="card flex flex-col items-center gap-3 p-6">
          {state === "rec" && <div className="text-2xl font-bold text-rose-600">{fmtMins(secs)}</div>}
          {state === "idle" && <p className="text-center text-sm text-stone-500">اضغط وابدأ القراءة غيباً، ثم اضغط مرة أخرى عند الانتهاء.</p>}
          {(state === "idle" || state === "rec") && (
            <button onClick={() => (state === "rec" ? rec.current?.stop() : start())} className={`grid size-20 place-items-center rounded-full text-white shadow-lg ${state === "rec" ? "mic-on bg-rose-600" : "bg-brand-800"}`} aria-label={state === "rec" ? "إيقاف" : "ابدأ التسجيل"}>
              <Icon name={state === "rec" ? "stop" : "mic"} className="size-9" />
            </button>
          )}
          {(state === "done" || state === "sending") && url && (
            <>
              <audio src={url} controls className="w-full" />
              <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} placeholder="ملاحظة لشيخك (اختياري)" className="w-full rounded-2xl bg-stone-50 px-4 py-3 ring-1 ring-stone-200" />
              <div className="grid w-full grid-cols-2 gap-3">
                <button className="btn-soft" disabled={state === "sending"} onClick={() => (setBlob(null), setStateR("idle"))}>
                  أعد التسجيل
                </button>
                <button className="btn-primary" disabled={state === "sending"} onClick={send}>
                  {state === "sending" ? "جارٍ الإرسال…" : "أرسل"}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

// ---------------- leaderboard of the circle ----------------
function BoardView() {
  const [days, setDays] = useState(7);
  const [rows, setRows] = useState<Awaited<ReturnType<typeof leaderboard>> | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    setRows(null);
    leaderboard(days)
      .then(setRows)
      .catch((e) => setErr(e.message));
  }, [days]);
  return (
    <div className="pb-28">
      <TopBar title="لوحة الصدارة" sub="زملاؤك في المركز والقسم" onBack={() => go("#/school")} />
      <div className="space-y-4 px-4">
        <div className="grid grid-cols-3 gap-2 rounded-2xl bg-white p-1 ring-1 ring-stone-200">
          {(
            [
              [1, "اليوم"],
              [7, "الأسبوع"],
              [30, "الشهر"],
            ] as const
          ).map(([d, l]) => (
            <button key={d} onClick={() => setDays(d)} className={`rounded-xl py-2.5 text-sm font-bold ${days === d ? "bg-brand-700 text-white" : "text-stone-600"}`}>
              {l}
            </button>
          ))}
        </div>
        {err && <div className="rounded-2xl bg-amber-50 p-3 text-sm text-amber-900">{err}</div>}
        {!rows && !err && <div className="py-10 text-center text-sm text-stone-500">جارٍ التحميل…</div>}
        {rows && (
          <div className="card divide-y divide-stone-100" data-testid="board-list">
            {rows.map((x, i) => (
              <div key={i} className={`flex items-center gap-3 px-4 py-3 ${x.me ? "bg-gold-50" : ""}`}>
                <span className={`grid size-9 place-items-center rounded-full text-sm font-bold ${i === 0 ? "bg-gold-500 text-white" : i === 1 ? "bg-stone-300 text-white" : i === 2 ? "bg-amber-700 text-white" : "bg-stone-100 text-stone-600"}`}>{ar(i + 1)}</span>
                <span className="min-w-0 flex-1 truncate font-bold">
                  {x.name}
                  {x.me && <span className="text-xs text-gold-700"> (أنت)</span>}
                </span>
                <span className="text-sm text-stone-600">
                  {ar(x.ayat)} آية · {fmtMins(x.secs)}
                </span>
              </div>
            ))}
          </div>
        )}
        <p className="text-xs leading-6 text-stone-500">تُحسب الآيات التي سمّعتها في رفيق الحفظ وأنت داخل بحساب المدرسة.</p>
      </div>
    </div>
  );
}

function ErrorPage({ text }: { text: string }) {
  return (
    <div className="pb-28">
      <TopBar title="مع شيخي" onBack={() => go("#/school")} />
      <div className="px-4">
        <div className="rounded-2xl bg-amber-50 p-4 text-sm text-amber-900">{text}</div>
      </div>
    </div>
  );
}

/** used by the result page: send a recitation that was recorded during reciting */
export async function sendFromSession(s: { from: number; to: number; sura: number; secs: number; ok: number; total: number; mistakes: unknown[] }, audio: Blob, note: string) {
  const title = suraOf(s.from) === suraOf(s.to) ? `${suraName(s.sura)} ${ar(ayahNo(s.from))}–${ar(ayahNo(s.to))}` : `${suraName(suraOf(s.from))} – ${suraName(suraOf(s.to))}`;
  return sendRecitation({ a0: s.from, a1: s.to, title, audio, secs: s.secs, auto_pct: s.total ? Math.round((s.ok / s.total) * 100) : undefined, auto_marks: s.mistakes, note });
}
