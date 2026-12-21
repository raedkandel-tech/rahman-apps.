"use client";
import { useSP, usePageParams } from "@/lib/page";
import Link from "next/link";
import { notFound } from "@/lib/nav";
import { get, getSettings } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { dateLabel } from "@/lib/utils";
import { ConfirmButton, PrintButton } from "@/components/client";
import Logo from "@/components/Logo";
import { deleteCertificate } from "../actions";

export default function CertificateView() {
  const searchParams = useSP() as Record<string, string | undefined>;
  const params = usePageParams();
  requireUser("certificates");
  const id = Number((params).id);
  const s = getSettings();
  const c = get<{ number: string; type: string; grade: string | null; signer: string | null; issue_date: string; notes: string | null; student: string; gender: string; program: string | null; teacher: string | null }>(
    `SELECT c.*, s.name AS student, s.gender, p.name AS program, t.name AS teacher FROM certificates c JOIN students s ON s.id = c.student_id
       LEFT JOIN programs p ON p.id = s.program_id LEFT JOIN teachers t ON t.id = s.teacher_id WHERE c.id = ?`, id);
  if (!c) notFound();
  const f = c.gender === "female";
  return (
    <div>
      <div className="no-print mb-5 flex flex-wrap items-center justify-between gap-3">
        <Link href="/certificates" className="link text-sm">→ العودة للشهادات</Link>
        <div className="flex gap-2">
          <form action={deleteCertificate.bind(null, id)}><ConfirmButton message="حذف الشهادة؟">حذف</ConfirmButton></form>
          <PrintButton label="طباعة الشهادة" />
        </div>
      </div>
      <p className="no-print mb-3 text-xs text-stone-500">نصيحة: عند الطباعة اختر الاتجاه «أفقي» وفعّل «رسومات الخلفية».</p>
      <div className="overflow-x-auto">
        <article className="landscape-page print-area relative mx-auto aspect-[297/210] w-[1000px] bg-[#fffdf6] p-6 shadow-lg" style={{ printColorAdjust: "exact", WebkitPrintColorAdjust: "exact" }}>
          <div className="absolute inset-4 rounded-sm border-[6px] border-double border-brand-800" />
          <div className="absolute inset-8 border border-gold-400" />
          {["top-6 right-6", "top-6 left-6", "bottom-6 right-6", "bottom-6 left-6"].map((p) => <div key={p} className={`absolute ${p} opacity-90`}><Logo size={46} /></div>)}
          <div className="relative flex h-full flex-col items-center justify-between px-24 py-10 text-center">
            <div className="flex flex-col items-center">
              <Logo size={64} />
              <p className="mt-2 font-display text-2xl font-bold text-brand-900">{s.academy_name}</p>
              <p className="mt-4 font-display text-[44px] leading-tight font-bold text-gold-600">{c.type}</p>
            </div>
            <div className="font-display text-xl leading-loose text-stone-800">
              <p>تشهد {s.academy_name} بأن {f ? "الطالبة" : "الطالب"}</p>
              <p className="my-1 text-4xl font-bold text-brand-800">{c.student}</p>
              <p>
                قد {f ? "أتمّت" : "أتمّ"} متطلبات «{c.type.replace(/^شهادة\s*/, "")}»{c.program ? ` ضمن برنامج ${c.program}` : ""}
                {c.grade ? <> بتقدير <b className="text-brand-800">{c.grade}</b></> : null}
                {c.notes ? ` ${c.notes}` : ""}.
              </p>
              <p className="mt-1 text-lg text-stone-600">سائلين الله {f ? "لها" : "له"} التوفيق والسداد، وأن {f ? "يجعلها" : "يجعله"} من أهل القرآن الذين هم أهل الله وخاصته.</p>
            </div>
            <div className="grid w-full grid-cols-3 items-end text-sm">
              <div className="text-right"><p className="text-stone-500">تاريخ الإصدار</p><p className="font-semibold">{dateLabel(c.issue_date)}</p><p className="mt-1 font-mono text-xs text-stone-400" dir="ltr" style={{ textAlign: "right" }}>{c.number}</p></div>
              <p className="font-display text-lg text-gold-600">﴿ وَرَتِّلِ الْقُرْآنَ تَرْتِيلًا ﴾</p>
              <div className="text-left"><p className="text-stone-500">{c.signer === s.director ? "مدير الأكاديمية" : "المعلم/ة"}</p><p className="mt-6 border-t border-stone-400 pt-1 font-display text-lg font-bold">{c.signer ?? s.director}</p></div>
            </div>
          </div>
        </article>
      </div>
    </div>
  );
}
