import { redirect } from "@/lib/nav";
import { requireUser } from "@/lib/auth";
import { drawerMove, endShift, OpError, startShift } from "@/lib/ops";
import { num, str } from "@/lib/utils";

async function wrap(fn: () => void, ok: string) {
  try { fn(); } catch (e) {
    if (e instanceof OpError) redirect(`/shift?err=${encodeURIComponent(e.message)}`);
    throw e;
  }
  redirect(`/shift?ok=${encodeURIComponent(ok)}`);
}
export async function openAction(fd: FormData) {
  const u = await requireUser("pos");
  await wrap(() => startShift(u, num(fd, "opening")), "تم فتح الوردية");
}
export async function closeAction(fd: FormData) {
  const u = await requireUser("pos");
  await wrap(() => endShift(u, num(fd, "counted"), str(fd, "notes") || null), "تم إغلاق الوردية");
}
export async function moveAction(fd: FormData) {
  const u = await requireUser("pos");
  const kind = str(fd, "kind") === "deposit" ? "deposit" : "withdrawal";
  await wrap(() => drawerMove(u, kind, num(fd, "amount"), str(fd, "note") || null), kind === "deposit" ? "تم الإيداع في الدرج" : "تم السحب من الدرج");
}
