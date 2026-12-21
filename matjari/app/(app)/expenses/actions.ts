import { redirect } from "@/lib/nav";
import { requireUser } from "@/lib/auth";
import { addExpense, deleteExpense, OpError } from "@/lib/ops";
import { num, optStr, str, today } from "@/lib/utils";

export async function addExpenseAction(fd: FormData) {
  const u = await requireUser("expenses");
  try {
    addExpense(u, { category: str(fd, "category") || "متفرقة", description: optStr(fd, "description"), amount: num(fd, "amount"), date: str(fd, "date") || today(), from_drawer: !!fd.get("from_drawer") });
  } catch (e) {
    if (e instanceof OpError) redirect(`/expenses?err=${encodeURIComponent(e.message)}`);
    throw e;
  }
  redirect(`/expenses?ok=${encodeURIComponent("تم تسجيل المصروف")}&m=${(str(fd, "date") || today()).slice(0, 7)}`);
}
export async function deleteExpenseAction(id: number) {
  const u = await requireUser("expenses");
  deleteExpense(u, id);
  redirect(`/expenses?ok=${encodeURIComponent("تم حذف المصروف")}`);
}
