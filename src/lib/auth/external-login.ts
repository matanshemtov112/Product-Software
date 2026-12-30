import { redirect } from "next/navigation";
import { audit } from "@/lib/audit";
import { db } from "@/lib/db";
import { displayMobile } from "@/lib/phone/format";
import { HOME_BY_ROLE } from "./session";
import { beginMfa, startSession } from "./start-session";
import { type ExternalIdentity, type MatchResult, matchUser } from "./supabase";

const candidate = {
  id: true,
  authUserId: true,
  email: true,
  phone: true,
  phoneVerifiedAt: true,
} as const;

/** המשתמש במערכת שמתאים לזהות שאומתה ב-Supabase */
export async function findUserFor(identity: ExternalIdentity): Promise<MatchResult> {
  const [linked, byEmail, byPhone] = await Promise.all([
    db.user.findUnique({ where: { authUserId: identity.authUserId }, select: candidate }),
    identity.email ? db.user.findUnique({ where: { email: identity.email }, select: candidate }) : null,
    identity.phone
      ? db.user.findMany({ where: { phone: displayMobile(identity.phone) }, select: candidate, take: 5 })
      : [],
  ]);
  return matchUser(identity, linked, byEmail, byPhone);
}

/**
 * מסיים כניסה עם Google או SMS: מקשר בפעם הראשונה, ואז בדיוק כמו אחרי סיסמה נכונה:
 * אימות דו-שלבי אם הופעל (ולמנהל מערכת הוא חובה), עוגיית התחברות עם גרסת ההתחברות, רישום ביומן.
 * מחזיר קוד שגיאה, או מעביר לאזור של המשתמש.
 */
export async function completeExternalLogin(
  identity: ExternalIdentity,
  method: "google" | "sms",
): Promise<"none" | "ambiguous" | "taken"> {
  const match = await findUserFor(identity);
  if ("error" in match) {
    await audit({
      action: "login.external.failed",
      actor: identity.email ?? identity.phone ?? identity.authUserId,
      details: { method, reason: match.error },
    });
    return match.error;
  }
  if (match.link) {
    // מקשרים רק אם המשתמש עדיין לא מקושר (מניעת מרוץ בין שתי כניסות במקביל)
    const linked = await db.user.updateMany({
      where: { id: match.user.id, authUserId: null },
      data: { authUserId: identity.authUserId },
    });
    if (linked.count === 0) return "taken";
    await audit({ action: "login.external.linked", userId: match.user.id, details: { method } });
  }
  const user = await db.user.findUniqueOrThrow({
    where: { id: match.user.id },
    select: { id: true, role: true, name: true, sessionVersion: true, totpEnabledAt: true },
  });
  if (user.totpEnabledAt) await beginMfa(user);
  await startSession(user);
  await audit({ action: "login.success", userId: user.id, actor: user.name, details: { method } });
  redirect(HOME_BY_ROLE[user.role]);
}
