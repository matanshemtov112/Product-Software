"use server";

import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/current";
import { HOME_BY_ROLE } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { pendingDocs, recordAcceptance } from "@/lib/legal/acceptance";

export interface AcceptState {
  error?: string;
}

/** אישור התנאים שעוד לא אושרו (משתמש שנוסף לצוות, או אחרי עדכון של הנוסח) */
export async function acceptPendingTerms(_: AcceptState, form: FormData): Promise<AcceptState> {
  const session = await getSession();
  if (!session) redirect("/login");
  const user = await db.user.findUniqueOrThrow({
    where: { id: session.userId },
    select: { id: true, role: true, isManager: true, customerId: true, supplierId: true },
  });
  const docs = await pendingDocs(user);
  if (docs.some((doc) => form.get(doc) !== "on")) return { error: "כדי להמשיך צריך לסמן את כל התיבות" };
  await recordAcceptance(user, docs, "gate");
  redirect(HOME_BY_ROLE[session.role]);
}
