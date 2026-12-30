import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { pendingDocs } from "./acceptance";

/**
 * נבדק בכל כניסה לאזור העסק או הספק:
 * חשבון שמחכה למחיקה עובר למסך שבו אפשר לבטל אותה, ומי שעוד לא אישר את התנאים בגרסה הנוכחית עובר למסך האישור.
 */
export async function accountGate(userId: string) {
  const user = await db.user.findUnique({
    where: { id: userId },
    select: { id: true, role: true, isManager: true, deletionRequestedAt: true },
  });
  if (!user) return;
  if (user.deletionRequestedAt) redirect("/account/privacy");
  if ((await pendingDocs(user)).length > 0) redirect("/account/terms");
}
