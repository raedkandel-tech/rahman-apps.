// «مع شيخي»: the student's school account, recitations sent to the sheikh and his corrections,
// the sheikh's review box, and the leaderboard of the student's circle.
import { useEffect, useMemo, useRef, useState } from "react";
import { getMic, releaseMic } from "./mic";
import { Q, ar, arQ, ayahIndex, ayahNo, suraLen, suraName, suraOf, words as ayahWords, suraTitle } from "./quran";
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
import { EN, L, LOCALE, PCT } from "./i18n";

const EXTRA_RULES: Record<string, string> = {
  makharij: L("مخارج الحروف", "Articulation points"),
  harakat: L("الحركات (تبديل حركة)", "Vowels (a vowel changed)"),
  sifat: L("صفات الحروف (تفخيم/ترقيق…)", "Letter qualities (heavy/light…)"),
  waqf: L("الوقف والابتداء", "Stopping and starting"),
  madd_tabii: L("مدّ طبيعي", "Natural madd"),
  other: L("أخرى", "Other"),
};
export const ruleName = (r: string | null) => (r ? (RULES as Record<string, { name: string }>)[r]?.name ?? EXTRA_RULES[r] ?? r : "");
const fmtDay = (iso: string) => new Date(iso).toLocaleDateString(LOCALE, { day: "numeric", month: "long" });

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
      <TopBar title={L("مع شيخي", "My teacher")} sub={L("حسابك في مدرسة الرحمن القرآنية", "Your Al-Rahman Quran school account")} onBack={() => go("#/settings")} />
      <div className="space-y-4 px-4">
        <div className="pattern-bg rounded-3xl p-5 text-sm leading-7 text-white/90">
          <Icon name="share" className="mb-2 size-8 text-gold-300" />
          {L(
            "أرسل تلاوتك إلى شيخك، فيسمعها ويعلّم على الكلمات أخطاء الحفظ والتجويد، ويكتب لك ملاحظته ودرجتك. وتظهر في لوحة الصدارة مع زملاء حلقتك.",
            "Send your recitation to your teacher, who listens, marks memorization and tajweed mistakes on the words, and writes a note and a grade. You also appear on the leaderboard with your circle.",
          )}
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
            else toast(L("أهلاً بك", "Welcome"));
          }}
        >
          <label className="block">
            <span className="mb-1 block text-sm font-bold text-stone-600">{L("اسم المستخدم", "Username")}</span>
            <input value={login} onChange={(e) => setLogin(e.target.value)} dir="ltr" autoCapitalize="off" autoCorrect="off" className="w-full rounded-2xl bg-stone-50 px-4 py-3 ring-1 ring-stone-200" data-testid="school-login" required />
          </label>
          <label className="block">
            <span className="mb-1 block text-sm font-bold text-stone-600">{L("كلمة المرور", "Password")}</span>
            <input value={pw} onChange={(e) => setPw(e.target.value)} type="password" dir="ltr" className="w-full rounded-2xl bg-stone-50 px-4 py-3 ring-1 ring-stone-200" data-testid="school-pass" required />
          </label>
          {err && <div className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700" data-testid="school-err">{err}</div>}
          <button className="btn-primary w-full" disabled={busy} data-testid="school-submit">
            {busy ? L("جارٍ الدخول…", "Signing in…") : L("دخول", "Sign in")}
          </button>
          <p className="text-center text-xs text-stone-500">{L("يُعطيك الحساب إداريو المدرسة. لا يوجد تسجيل ذاتي.", "Accounts are given by the school administration; there is no self sign-up.")}</p>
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
        title={L("مع شيخي", "My teacher")}
        sub={me.name}
        onBack={() => go("#/settings")}
        right={
          <button
            className="chip bg-white text-stone-600 ring-stone-200"
            onClick={() => {
              if (confirm(L("الخروج من حساب المدرسة؟", "Sign out of the school account?"))) signOut();
            }}
          >
            {L("خروج", "Sign out")}
          </button>
        }
      />
      <div className="space-y-4 px-4">
        {me.student && (
          <div className="grid grid-cols-2 gap-3">
            <button className="btn-primary" onClick={() => go("#/school/rec")} data-testid="record-send">
              <Icon name="mic" className="size-5" /> {L("سجّل وأرسل", "Record & send")}
            </button>
            <button className="btn-soft" onClick={() => go("#/school/board")} data-testid="board">
              <Icon name="star" className="size-5 text-gold-500" /> {L("لوحة الصدارة", "Leaderboard")}
            </button>
          </div>
        )}
        {me.student && <p className="text-xs leading-6 text-stone-500">{L("ويمكنك إرسال أي تسميع من صفحة نتيجته بزر «أرسل إلى شيخي».", "You can also send any recitation from its result page with «Send to my teacher».")}</p>}
        {me.reviewer && (
          <div className="grid grid-cols-2 gap-2 rounded-2xl bg-white p-1 ring-1 ring-stone-200">
            {(
              [
                ["new", `${L("بانتظار المراجعة", "Waiting")}${list ? ` (${ar(others.filter((r) => r.status === "new").length)})` : ""}`],
                ["reviewed", L("تمت مراجعتها", "Reviewed")],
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
              {L("إعادة المحاولة", "Try again")}
            </button>
          </div>
        )}
        {!list && !err && <div className="py-10 text-center text-sm text-stone-500">{L("جارٍ التحميل…", "Loading…")}</div>}
        {list && (
          <div className="space-y-2" data-testid="rec-list">
            {shown.length ? shown.map((r) => <RecRow key={r.id} r={r} showName={me.reviewer} />) : <Empty icon="list" text={me.reviewer ? L("لا توجد تسميعات هنا.", "No recitations here.") : L("لم ترسل أي تسميع بعد.", "You have not sent a recitation yet.")} />}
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
          {r.status === "reviewed" ? ` · ${L("روجعت", "reviewed")}${r.marks ? ` · ${ar(r.marks)} ${L("ملاحظة", "notes")}` : ""}` : L(" · بانتظار الشيخ", " · waiting for the teacher")}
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
        if (!x) throw new Error(L("لم يُعثر على هذا التسميع", "Recitation not found"));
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
  if (!r) return <div className="py-20 text-center text-sm text-stone-500">{L("جارٍ التحميل…", "Loading…")}</div>;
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
        {r.note && <div className="rounded-2xl bg-sky-50 p-3 text-sm text-sky-900">{L("ملاحظة الطالب:", "Student's note:")} {r.note}</div>}
        {r.status === "reviewed" && !canEdit && (
          <div className="pattern-bg rounded-3xl p-4 text-white" data-testid="review-result">
            <div className="flex items-center justify-between">
              <span className="font-bold">{L("تقييم الشيخ", "Teacher's review")}</span>
              {r.grade !== null && <span className="text-2xl font-bold text-gold-300">{ar(r.grade)}{PCT}</span>}
            </div>
            {r.comment && <p className="mt-2 text-sm leading-7 text-white/90">{r.comment}</p>}
            <div className="mt-2 text-xs text-white/70">
              {L(`أخطاء الحفظ ${ar(hifzN)} · ملاحظات التجويد ${ar(tajN)}`, `Memorization mistakes ${hifzN} · tajweed notes ${tajN}`)}
            </div>
          </div>
        )}
        {r.status === "new" && !canEdit && <div className="rounded-2xl bg-gold-50 p-3 text-sm text-gold-700">{L("بانتظار مراجعة الشيخ. ستظهر ملاحظاته هنا على الكلمات.", "Waiting for the teacher. Their notes will appear here on the words.")}</div>}
        {canEdit && <p className="text-xs leading-6 text-stone-500">{L("استمع للتسجيل، واضغط على أي كلمة لتعلّم عليها خطأ حفظ أو ملاحظة تجويد. الكلمات المنقّطة اكتشف التطبيق فيها خطأً آلياً.", "Listen to the recording and tap any word to mark a memorization mistake or a tajweed note. Dotted words are mistakes the app found.")}</p>}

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
                <span className="ayah-mark">{"\u06DD" + arQ(ayahNo(a))} </span>
              </span>
            ))}
          </p>
        </article>
        <div className="flex flex-wrap gap-3 text-xs text-stone-500">
          <span className="rounded bg-rose-100 px-1 text-rose-700">{L("خطأ حفظ", "Memorization")}</span>
          <span className="rounded bg-orange-100 px-1 text-orange-700">{L("ملاحظة تجويد", "Tajweed")}</span>
          <span className="underline decoration-dotted decoration-rose-400 underline-offset-4">{L("خطأ اكتشفه التطبيق", "Found by the app")}</span>
        </div>
        {marks.length > 0 && (
          <div className="card divide-y divide-stone-100" data-testid="marks-list">
            {marks.map((m) => (
              <div key={m.id} className="flex items-center gap-2 px-3 py-2 text-sm">
                <span className={`rounded-full px-2 text-xs font-bold ${m.kind === "hifz" ? "bg-rose-100 text-rose-700" : "bg-orange-100 text-orange-700"}`}>{m.kind === "hifz" ? L("حفظ", "Hifz") : ruleName(m.rule) || L("تجويد", "Tajweed")}</span>
                <span className="quran !text-[19px] !leading-normal">{ayahWords(m.ayah)[m.word]}</span>
                <span className="text-xs text-stone-500">{L("آية", "Ayah")} {ar(ayahNo(m.ayah))}</span>
                {m.comment && <span className="min-w-0 flex-1 truncate text-stone-600">— {m.comment}</span>}
              </div>
            ))}
          </div>
        )}
        {canEdit && (
          <div className="card space-y-3 p-4" data-testid="review-form">
            <div className="flex items-center justify-between">
              <span className="font-bold text-brand-900">{L("الدرجة", "Grade")}</span>
              <span className="text-xl font-bold text-brand-700">{ar(grade)}{PCT}</span>
            </div>
            <input type="range" min={0} max={100} value={grade} onChange={(e) => setGrade(+e.target.value)} className="w-full accent-[var(--color-brand-600)]" />
            <textarea value={comment} onChange={(e) => setComment(e.target.value)} rows={3} placeholder={L("كلمة للطالب (اختياري)", "A word to the student (optional)")} className="w-full rounded-2xl bg-stone-50 px-4 py-3 ring-1 ring-stone-200" data-testid="review-comment" />
            <button
              className="btn-primary w-full"
              disabled={busy}
              data-testid="review-save"
              onClick={async () => {
                setBusy(true);
                try {
                  await saveReview(r.id, grade, comment);
                  toast(L("حُفظت المراجعة وأُبلغ الطالب", "Review saved; the student is told"));
                  go("#/school");
                } catch (e) {
                  toast((e as Error).message);
                }
                setBusy(false);
              }}
            >
              {r.status === "reviewed" ? L("تحديث المراجعة", "Update the review") : L("إنهاء المراجعة", "Finish the review")}
            </button>
          </div>
        )}
        {!canEdit && r.student_id === me.id && (
          <button
            className="btn-soft w-full text-rose-600"
            onClick={async () => {
              if (!confirm(L("حذف هذا التسميع وتسجيله نهائياً؟", "Delete this recitation and its recording for good?"))) return;
              try {
                await deleteRecitation(r);
                go("#/school");
              } catch (e) {
                toast((e as Error).message);
              }
            }}
          >
            {L("حذف التسميع", "Delete the recitation")}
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
    <Sheet open={!!sel} onClose={onClose} title={sel ? L(`الآية ${ar(ayahNo(sel.ayah))}`, `Ayah ${ayahNo(sel.ayah)}`) : ""}>
      {sel && (
        <div className="space-y-3">
          <p className="quran !text-center !text-[34px]">{word}</p>
          {auto && <div className="rounded-xl bg-stone-50 p-2 text-center text-xs text-stone-600">{L("اكتشف التطبيق:", "The app found:")} {auto.st === "skip" ? L("كلمة متروكة", "a word left out") : auto.st === "hint" ? L("استعان بتلميح", "a hint used") : L("خطأ", "a mistake")}{auto.said ? L(` (سمع «${auto.said}»)`, ` (heard «${auto.said}»)`) : ""}</div>}
          {marks.map((m) => (
            <div key={m.id} className="flex items-center gap-2 rounded-xl bg-stone-50 p-2 text-sm">
              <span className={`rounded-full px-2 text-xs font-bold ${m.kind === "hifz" ? "bg-rose-100 text-rose-700" : "bg-orange-100 text-orange-700"}`}>{m.kind === "hifz" ? L("خطأ حفظ", "Memorization") : ruleName(m.rule)}</span>
              <span className="min-w-0 flex-1">{m.comment}</span>
              {canEdit && (
                <button className="text-xs font-bold text-rose-600" onClick={() => onRemove(m.id)}>
                  {L("حذف", "Delete")}
                </button>
              )}
            </div>
          ))}
          {canEdit && (
            <div className="space-y-3 border-t border-stone-100 pt-3">
              <div className="grid grid-cols-2 gap-2 rounded-2xl bg-white p-1 ring-1 ring-stone-200">
                <button onClick={() => setKind("hifz")} className={`rounded-xl py-2 text-sm font-bold ${kind === "hifz" ? "bg-rose-600 text-white" : "text-stone-600"}`} data-testid="kind-hifz">
                  {L("خطأ حفظ", "Memorization")}
                </button>
                <button onClick={() => setKind("tajweed")} className={`rounded-xl py-2 text-sm font-bold ${kind === "tajweed" ? "bg-orange-500 text-white" : "text-stone-600"}`} data-testid="kind-tajweed">
                  {L("ملاحظة تجويد", "Tajweed note")}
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
              <input value={cmt} onChange={(e) => setCmt(e.target.value)} placeholder={L("تعليق قصير (اختياري)", "Short comment (optional)")} className="w-full rounded-2xl bg-stone-50 px-4 py-3 ring-1 ring-stone-200" data-testid="mark-comment" />
              <button className="btn-primary w-full" onClick={() => onAdd(kind, kind === "tajweed" ? rule : null, cmt)} data-testid="mark-add">
                {L("أضف الملاحظة", "Add the note")}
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
  useEffect(() => () => {
    if (rec.current?.state === "recording") rec.current.stop();
  }, []);
  const n = suraLen(sura);
  const start = async () => {
    try {
      const stream = await getMic();
      const type = ["audio/webm;codecs=opus", "audio/mp4", "audio/webm"].find((t) => MediaRecorder.isTypeSupported?.(t));
      const r = new MediaRecorder(stream, type ? { mimeType: type, audioBitsPerSecond: 48000 } : undefined);
      const parts: Blob[] = [];
      r.ondataavailable = (e) => e.data.size && parts.push(e.data);
      r.onstop = () => {
        releaseMic();
        setBlob(new Blob(parts, { type: (r.mimeType || "audio/webm").split(";")[0] }));
        setStateR("done");
      };
      rec.current = r;
      t0.current = Date.now();
      setSecs(0);
      r.start(1000);
      setStateR("rec");
    } catch {
      toast(L("لم يُسمح باستخدام الميكروفون", "The microphone was not allowed"));
    }
  };
  const send = async () => {
    if (!blob) return;
    setStateR("sending");
    try {
      const a0 = ayahIndex(sura, from);
      const a1 = ayahIndex(sura, Math.max(from, to));
      await sendRecitation({ a0, a1, title: `${suraName(sura)} ${ar(from)}–${ar(Math.max(from, to))}`, audio: blob, secs, note });
      toast(L("أُرسل التسميع إلى شيخك", "Sent to your teacher"));
      go("#/school");
    } catch (e) {
      toast((e as Error).message);
      setStateR("done");
    }
  };
  return (
    <div className="pb-28">
      <TopBar title={L("سجّل وأرسل لشيخك", "Record and send to your teacher")} onBack={() => go("#/school")} />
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
                {ar(i + 1)}. {suraTitle(i)}
              </option>
            ))}
          </select>
          <div className="grid grid-cols-2 gap-3">
            <label className="text-sm font-bold text-stone-600">
              {L("من الآية", "From ayah")}
              <input type="number" min={1} max={n} value={from} disabled={state !== "idle"} onChange={(e) => setFrom(Math.max(1, Math.min(n, +e.target.value || 1)))} className="mt-1 w-full rounded-2xl bg-stone-50 px-4 py-3 ring-1 ring-stone-200" />
            </label>
            <label className="text-sm font-bold text-stone-600">
              {L("إلى الآية", "To ayah")}
              <input type="number" min={from} max={n} value={to} disabled={state !== "idle"} onChange={(e) => setTo(Math.max(1, Math.min(n, +e.target.value || 1)))} className="mt-1 w-full rounded-2xl bg-stone-50 px-4 py-3 ring-1 ring-stone-200" />
            </label>
          </div>
        </div>
        <div className="card flex flex-col items-center gap-3 p-6">
          {state === "rec" && <div className="text-2xl font-bold text-rose-600">{fmtMins(secs)}</div>}
          {state === "idle" && <p className="text-center text-sm text-stone-500">{L("اضغط وابدأ القراءة غيباً، ثم اضغط مرة أخرى عند الانتهاء.", "Tap and recite from memory; tap again when you finish.")}</p>}
          {(state === "idle" || state === "rec") && (
            <button onClick={() => (state === "rec" ? rec.current?.stop() : start())} className={`grid size-20 place-items-center rounded-full text-white shadow-lg ${state === "rec" ? "mic-on bg-rose-600" : "bg-brand-800"}`} aria-label={state === "rec" ? L("إيقاف", "Stop") : L("ابدأ التسجيل", "Start recording")}>
              <Icon name={state === "rec" ? "stop" : "mic"} className="size-9" />
            </button>
          )}
          {(state === "done" || state === "sending") && url && (
            <>
              <audio src={url} controls className="w-full" />
              <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} placeholder={L("ملاحظة لشيخك (اختياري)", "A note to your teacher (optional)")} className="w-full rounded-2xl bg-stone-50 px-4 py-3 ring-1 ring-stone-200" />
              <div className="grid w-full grid-cols-2 gap-3">
                <button className="btn-soft" disabled={state === "sending"} onClick={() => (setBlob(null), setStateR("idle"))}>
                  {L("أعد التسجيل", "Record again")}
                </button>
                <button className="btn-primary" disabled={state === "sending"} onClick={send}>
                  {state === "sending" ? L("جارٍ الإرسال…", "Sending…") : L("أرسل", "Send")}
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
      <TopBar title={L("لوحة الصدارة", "Leaderboard")} sub={L("زملاؤك في المركز والقسم", "Your classmates")} onBack={() => go("#/school")} />
      <div className="space-y-4 px-4">
        <div className="grid grid-cols-3 gap-2 rounded-2xl bg-white p-1 ring-1 ring-stone-200">
          {(
            [
              [1, L("اليوم", "Today")],
              [7, L("الأسبوع", "Week")],
              [30, L("الشهر", "Month")],
            ] as const
          ).map(([d, l]) => (
            <button key={d} onClick={() => setDays(d)} className={`rounded-xl py-2.5 text-sm font-bold ${days === d ? "bg-brand-700 text-white" : "text-stone-600"}`}>
              {l}
            </button>
          ))}
        </div>
        {err && <div className="rounded-2xl bg-amber-50 p-3 text-sm text-amber-900">{err}</div>}
        {!rows && !err && <div className="py-10 text-center text-sm text-stone-500">{L("جارٍ التحميل…", "Loading…")}</div>}
        {rows && (
          <div className="card divide-y divide-stone-100" data-testid="board-list">
            {rows.map((x, i) => (
              <div key={i} className={`flex items-center gap-3 px-4 py-3 ${x.me ? "bg-gold-50" : ""}`}>
                <span className={`grid size-9 place-items-center rounded-full text-sm font-bold ${i === 0 ? "bg-gold-500 text-white" : i === 1 ? "bg-stone-300 text-white" : i === 2 ? "bg-amber-700 text-white" : "bg-stone-100 text-stone-600"}`}>{ar(i + 1)}</span>
                <span className="min-w-0 flex-1 truncate font-bold">
                  {x.name}
                  {x.me && <span className="text-xs text-gold-700">{L(" (أنت)", " (you)")}</span>}
                </span>
                <span className="text-sm text-stone-600">
                  {ar(x.ayat)} {L("آية", "ayat")} · {fmtMins(x.secs)}
                </span>
              </div>
            ))}
          </div>
        )}
        <p className="text-xs leading-6 text-stone-500">{L("تُحسب الآيات التي سمّعتها في رفيق الحفظ وأنت داخل بحساب المدرسة.", "Counts the ayat you recited in Rafiq while signed in with the school account.")}</p>
      </div>
    </div>
  );
}

function ErrorPage({ text }: { text: string }) {
  return (
    <div className="pb-28">
      <TopBar title={L("مع شيخي", "My teacher")} onBack={() => go("#/school")} />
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
