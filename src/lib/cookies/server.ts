import { cookies } from "next/headers";
import { allows, CONSENT_COOKIE, parseConsent, type Consent, type OptionalCategory } from "./consent";

/** הבחירה הנוכחית של המבקר, או null אם עוד לא בחר (או שהבחירה פגה) */
export async function getConsent(): Promise<Consent | null> {
  return parseConsent((await cookies()).get(CONSENT_COOKIE)?.value);
}

/** לשימוש בשרת לפני טעינת כל דבר שאינו הכרחי */
export async function hasConsent(category: OptionalCategory): Promise<boolean> {
  return allows(await getConsent(), category);
}
