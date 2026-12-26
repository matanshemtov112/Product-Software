import { audit } from "@/lib/audit";
import { LIMITS, rateLimit } from "@/lib/rate-limit";

export type LimitKind = keyof typeof LIMITS;

/** ההודעה למשתמש כשהוא מגיע למגבלה */
export const LIMIT_MESSAGE: Partial<Record<LimitKind, string>> = {
  adminActions: "בוצעו הרבה פעולות ניהול בזמן קצר. נסו שוב בעוד כמה דקות.",
  imageUploads: "העליתם הרבה תמונות בשעה האחרונה. נסו שוב מאוחר יותר.",
  documentUploads: "העליתם הרבה מסמכים בשעה האחרונה. נסו שוב מאוחר יותר.",
  teamAdds: "הוספתם הרבה משתמשים היום. נסו שוב מחר, או פנו אלינו.",
  cardAttempts: "יותר מדי ניסיונות תשלום בשעה האחרונה. נסו שוב מאוחר יותר.",
  priceListDownloads: "הורדתם את המחירון הרבה פעמים בשעה האחרונה. נסו שוב מאוחר יותר.",
  passwordResetSubmit: "יותר מדי ניסיונות. נסו שוב בעוד שעה.",
  dataExports: "הורדתם את המידע הרבה פעמים היום. נסו שוב מחר.",
};

export const limitMessage = (kind: LimitKind) => LIMIT_MESSAGE[kind] ?? "יותר מדי ניסיונות. נסו שוב מאוחר יותר.";

/**
 * סופר פעולה ומחזיר true אם היא מעבר למגבלה. חריגה נרשמת ביומן הפעולות (rate.limited),
 * ובפעולות ניהול ותשלום גם נשלחת התראה למנהלי המערכת.
 */
export async function overLimit(
  kind: LimitKind,
  key: string,
  who: { userId?: string; actor?: string } = {},
): Promise<boolean> {
  if (await rateLimit.hit(`${kind}:${key}`, LIMITS[kind])) return false;
  await audit({ action: "rate.limited", userId: who.userId, actor: who.actor, details: { kind } });
  return true;
}
