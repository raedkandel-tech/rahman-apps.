import { all, get, run, tx, nextNumber } from "./db";
import { refreshInvoiceStatus } from "./finance";
import { addDays, shiftMonth, thisMonth, toISODate } from "./utils";

const TEACHERS: [string, string, string, string, number][] = [
  ["محمد الحلبي", "male", "سوريا", "per_session", 2.5],
  ["فاطمة الزهراء", "female", "تركيا", "per_session", 2.5],
  ["عبد الرحمن الشامي", "male", "الأردن", "monthly", 120],
  ["آمنة القاسم", "female", "سوريا", "per_session", 2],
];
const NAMES_M = ["أحمد", "يوسف", "عمر", "إبراهيم", "خالد", "حمزة", "زيد", "أنس", "بلال", "سليمان", "معاذ", "عبد الله"];
const NAMES_F = ["مريم", "سارة", "خديجة", "رقية", "هاجر", "سمية", "جنى", "ليان"];
const FAMILY = ["العلي", "الأحمد", "الخطيب", "الحسن", "النجار", "الشيخ", "السيد", "البكري", "الدمشقي", "المصري"];
const COUNTRIES = ["ألمانيا", "تركيا", "السعودية", "سوريا", "السويد", "هولندا", "قطر", "كندا", "فرنسا", "الإمارات"];
const METHODS = ["شام كاش", "باي بال", "Mastercard / Visa", "حوالة بنكية"];
const SURAHS = ["البقرة", "آل عمران", "النساء", "الكهف", "مريم", "يس", "الملك", "النبأ", "الرحمن", "الواقعة"];
const RATINGS = ["ممتاز", "جيد جداً", "جيد", "ممتاز", "جيد جداً"];

/** Seed realistic sample data (only into an empty database). */
export function loadDemoData(): string {
  const has = get<{ c: number }>("SELECT COUNT(*) AS c FROM students")!.c;
  if (has > 0) return "يوجد طلاب في النظام بالفعل — البيانات التجريبية تُحمّل فقط على قاعدة فارغة";
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)];

  tx(() => {
    const tIds = TEACHERS.map(([n, g, c, pt, r]) =>
      Number(run("INSERT INTO teachers (name, gender, country, pay_type, pay_rate, specialty, phone, join_date) VALUES (?,?,?,?,?,?,?,?)",
        n, g, c, pt, r, "تحفيظ وتجويد", `+90555${Math.floor(1000000 + rnd() * 8999999)}`, "2025-09-01").lastInsertRowid));
    const programs = all<{ id: number }>("SELECT id FROM programs").map((p) => p.id);
    const plans = all<{ id: number; monthly_fee: number }>("SELECT id, monthly_fee FROM plans");
    const now = thisMonth();
    const students: { id: number; teacher: number; join: string }[] = [];
    for (let i = 0; i < 24; i++) {
      const female = i % 3 === 0;
      const name = `${pick(female ? NAMES_F : NAMES_M)} ${pick(FAMILY)}`;
      const plan = pick(plans);
      const teacher = female ? tIds[[1, 3][i % 2]] : tIds[[0, 2][i % 2]];
      const joinMonth = shiftMonth(now, -Math.floor(rnd() * 6));
      const status = i < 20 ? "active" : i < 22 ? "trial" : "paused";
      const id = Number(run(
        `INSERT INTO students (name, gender, phone, country, program_id, plan_id, teacher_id, monthly_fee, discount, status, join_date, progress, guardian_name)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        name, female ? "female" : "male", `+49151${Math.floor(1000000 + rnd() * 8999999)}`, pick(COUNTRIES), pick(programs), plan.id, teacher,
        plan.monthly_fee, i % 7 === 0 ? 5 : 0, status, `${joinMonth}-0${1 + Math.floor(rnd() * 8)}`, `الجزء ${1 + Math.floor(rnd() * 29)}`,
        rnd() > 0.5 ? `أبو ${pick(NAMES_M)}` : null).lastInsertRowid);
      students.push({ id, teacher, join: joinMonth });
    }

    // circles: several circles for the same program and level, each with one or more teachers
    const p0 = programs[0] ?? null;
    const mk = (name: string, level: string, gender: string, days: string, time: string, ts: number[]) => {
      const c = Number(run("INSERT INTO circles (name, program_id, level, gender, days, time, capacity) VALUES (?,?,?,?,?,?,10)", name, p0, level, gender, days, time).lastInsertRowid);
      for (const t of ts) run("INSERT INTO circle_teachers (circle_id, teacher_id) VALUES (?, ?)", c, t);
      return c;
    };
    const cM1 = mk("حلقة أبي بن كعب", "مبتدئ", "male", "السبت، الاثنين، الأربعاء", "5:00 م", [tIds[0]]);
    const cM2 = mk("حلقة زيد بن ثابت", "مبتدئ", "male", "الأحد، الثلاثاء، الخميس", "6:00 م", [tIds[2], tIds[0]]);
    const cF1 = mk("حلقة خديجة", "مبتدئ", "female", "السبت، الاثنين", "4:00 م", [tIds[1]]);
    const cF2 = mk("حلقة عائشة", "متوسط", "female", "الأحد، الأربعاء", "4:00 م", [tIds[3], tIds[1]]);
    for (const st of students) {
      const t = st.teacher;
      const c = t === tIds[0] ? cM1 : t === tIds[2] ? cM2 : t === tIds[1] ? cF1 : cF2;
      run("UPDATE students SET circle_id = ?, program_id = ? WHERE id = ?", c, p0, st.id);
    }

    // invoices + payments for the last 6 months
    for (let k = 5; k >= 0; k--) {
      const period = shiftMonth(now, -k);
      for (const s of students) {
        if (s.join > period) continue;
        const st = get<{ monthly_fee: number; discount: number; status: string }>("SELECT monthly_fee, discount, status FROM students WHERE id = ?", s.id)!;
        if (st.status !== "active") continue;
        const issue = `${period}-01`;
        const invId = Number(run(
          "INSERT INTO invoices (number, student_id, period, description, amount, discount, issue_date, due_date) VALUES (?,?,?,?,?,?,?,?)",
          nextNumber("invoices", "invoice_prefix"), s.id, period, "رسوم الاشتراك الشهري", st.monthly_fee, st.discount, issue, addDays(issue, 7)).lastInsertRowid);
        const r = rnd();
        const net = st.monthly_fee - st.discount;
        const payAmount = k === 0 ? (r < 0.45 ? net : r < 0.55 ? net / 2 : 0) : r < 0.9 ? net : r < 0.95 ? net / 2 : 0;
        if (payAmount > 0) {
          run("INSERT INTO payments (receipt_no, invoice_id, student_id, amount, method, date) VALUES (?,?,?,?,?,?)",
            nextNumber("payments", "receipt_prefix"), invId, s.id, payAmount, pick(METHODS), addDays(issue, Math.floor(rnd() * 10)));
        }
        refreshInvoiceStatus(invId);
      }
      // session reports (~2 per week per student)
      const [y, m] = period.split("-").map(Number);
      const days = new Date(y, m, 0).getDate();
      const lastDay = k === 0 ? new Date().getDate() : days;
      for (const s of students) {
        if (s.join > period) continue;
        for (let d = 2; d <= lastDay; d += 3 + Math.floor(rnd() * 2)) {
          const r = rnd();
          const att = r < 0.86 ? "present" : r < 0.93 ? "absent" : "excused";
          run("INSERT INTO session_reports (student_id, teacher_id, date, attendance, lesson, memorization, rating) VALUES (?,?,?,?,?,?,?)",
            s.id, s.teacher, toISODate(new Date(y, m - 1, d)), att,
            att === "present" ? `سورة ${pick(SURAHS)} — الآيات ${1 + Math.floor(rnd() * 40)}-${45 + Math.floor(rnd() * 20)}` : null,
            att === "present" ? `${1 + Math.floor(rnd() * 2)} صفحة` : null, att === "present" ? pick(RATINGS) : null);
        }
      }
      // expenses
      const date = `${period}-05`;
      run("INSERT INTO expenses (category, description, amount, method, date) VALUES (?,?,?,?,?)", "اشتراكات المنصات (Zoom وغيرها)", "اشتراك Zoom Pro", 15.99, "Mastercard / Visa", date);
      if (k % 2 === 0) run("INSERT INTO expenses (category, description, amount, method, date) VALUES (?,?,?,?,?)", "إعلانات وتسويق", "إعلان ممول فيسبوك", 40, "Mastercard / Visa", addDays(date, 6));
      run("INSERT INTO expenses (category, description, amount, method, date) VALUES (?,?,?,?,?)", "رسوم تحويل وعمولات", "عمولات باي بال", 8 + Math.floor(rnd() * 10), "باي بال", addDays(date, 20));
    }
    // salaries for previous months
    for (let k = 5; k >= 1; k--) {
      const period = shiftMonth(now, -k);
      for (const [i, tid] of tIds.entries()) {
        const [, , , pt, rate] = TEACHERS[i];
        const sessions = get<{ c: number }>("SELECT COUNT(*) AS c FROM session_reports WHERE teacher_id = ? AND substr(date,1,7) = ? AND attendance IN ('present','absent')", tid, period)!.c;
        const due = pt === "monthly" ? rate : sessions * rate;
        if (due > 0) run("INSERT INTO expenses (category, description, amount, method, date, teacher_id, period) VALUES (?,?,?,?,?,?,?)",
          "رواتب المعلمين", `راتب ${TEACHERS[i][0]}`, due, "شام كاش", `${shiftMonth(period, 1)}-03`, tid, period);
      }
    }
    // exams & certificates
    for (const s of students.slice(0, 4)) run("INSERT INTO exams (student_id, title, part, examiner, date, time) VALUES (?,?,?,?,?,?)", s.id, "اختبار سبر", `الأجزاء 1-${5 * (1 + Math.floor(rnd() * 3))}`, "الشيخ رائد قنديل", addDays(toISODate(new Date()), 2 + Math.floor(rnd() * 12)), "18:00");
    for (const s of students.slice(4, 7)) {
      run("INSERT INTO exams (student_id, title, part, examiner, date, status, score, grade) VALUES (?,?,?,?,?,?,?,?)", s.id, "اختبار سبر", "الأجزاء 1-5", "الشيخ رائد قنديل", addDays(toISODate(new Date()), -20), "passed", 92, "ممتاز");
      run("INSERT INTO certificates (number, student_id, type, grade, signer, issue_date) VALUES (?,?,?,?,?,?)", nextNumber("certificates", "certificate_prefix"), s.id, "شهادة حفظ خمسة أجزاء", "ممتاز", "الشيخ رائد قنديل", addDays(toISODate(new Date()), -18));
    }
  });
  return "تم تحميل البيانات التجريبية: 4 معلمين، 24 طالباً، 6 أشهر من الفواتير والدفعات والتقارير";
}

/** Delete all operational data but keep users, settings, programs and plans. */
export function wipeData() {
  tx(() => {
    for (const t of ["payments", "invoices", "session_reports", "exams", "certificates", "expenses", "students", "circle_teachers", "circles", "teachers", "activity_log"]) run(`DELETE FROM ${t}`);
    run("UPDATE users SET teacher_id = NULL");
  });
}
