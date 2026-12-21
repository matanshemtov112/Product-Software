"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/current";
import { HOME_BY_ROLE } from "@/lib/auth/session";
import { clearSessionCookie } from "@/lib/auth/start-session";
import { cancelDeletion, deletionBlocker, requestDeletion } from "@/lib/privacy/account-deletion";

export interface DeletionState {
  error?: string;
}

/** בקשה למחוק את החשבון: צריך להקליד "מחיקה" לאישור. המשתמש מנותק מכל המכשירים */
export async function deleteMyAccount(_: DeletionState, form: FormData): Promise<DeletionState> {
  const session = await getSession();
  if (!session) redirect("/login");
  if (String(form.get("confirm") ?? "").trim() !== "מחיקה") return { error: "כדי לאשר, הקלידו את המילה מחיקה" };
  const blocker = await deletionBlocker(session.userId);
  if (blocker) return { error: blocker };
  await requestDeletion(session.userId);
  clearSessionCookie(await cookies());
  redirect("/login?out=deletion");
}

export async function cancelMyDeletion() {
  const session = await getSession();
  if (!session) redirect("/login");
  await cancelDeletion(session.userId);
  redirect(HOME_BY_ROLE[session.role]);
}
