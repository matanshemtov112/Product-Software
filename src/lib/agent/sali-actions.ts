"use server";

import { revalidatePath } from "next/cache";
import { getSession } from "@/lib/auth/current";
import { db } from "@/lib/db";

/** הדלקה או כיבוי של סלי בפינת המסך, לכל משתמש לעצמו. העוזר עצמו נשאר זמין מהתפריט */
export async function setSaliHidden(hidden: boolean): Promise<void> {
  const session = await getSession();
  if (!session || session.role === "ADMIN") return;
  await db.user.update({
    where: { id: session.userId },
    data: { saliHidden: hidden },
  });
  revalidatePath(session.role === "CUSTOMER" ? "/customer" : "/supplier", "layout");
}

/** אותו דבר מטופס (עובד גם בלי JavaScript) */
export async function saliSettingForm(form: FormData): Promise<void> {
  await setSaliHidden(form.get("hidden") === "1");
}
