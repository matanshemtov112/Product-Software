import { randomBytes } from "node:crypto";
import { luhnValid } from "@/lib/payments/holds";
import { billingProvider } from "./lead-billing";

/**
 * חברת הסליקה לחיוב הספקים. כרגע רק "demo" (בלי כסף אמיתי). חברה אמיתית (Cardcom, Tranzila, Grow, PayPlus):
 * הכרטיס מוזן בדף המאובטח שלה, היא מחזירה אסימון, ובחיוב החודשי שולחים לה את האסימון והסכום.
 * אצלנו לא נשמר מספר כרטיס ולא CVV.
 */

/** בהדגמה: כרטיס שמסתיים ב-0002 נדחה בהזנה, וכרטיס שמסתיים ב-0069 נשמר אבל כל חיוב שלו נכשל */
export const DEMO_DECLINED_ON_SAVE = "0002";
export const DEMO_DECLINED_ON_CHARGE = "0069";

/** לאן שולחים את הספק כדי להזין כרטיס */
export function cardSetupUrl(): string | null {
  return billingProvider() === "demo" ? "/payments/demo/card" : null;
}

export type TokenizeResult =
  | { ok: true; token: string; last4: string; brand: string | null }
  | { ok: false; reason: string };

/** הדגמה בלבד: "שמירת" כרטיס. בחברה אמיתית זה קורה אצלה, ואנחנו מקבלים רק את האסימון */
export function demoTokenize(number: string): TokenizeResult {
  const digits = number.replace(/\D/g, "");
  if (digits.length < 12 || digits.length > 19 || !luhnValid(digits))
    return { ok: false, reason: "מספר כרטיס לא תקין" };
  if (digits.endsWith(DEMO_DECLINED_ON_SAVE))
    return { ok: false, reason: "הכרטיס נדחה על ידי חברת האשראי" };
  const last4 = digits.slice(-4);
  return {
    ok: true,
    token: `demo_${randomBytes(12).toString("hex")}_${last4}`,
    last4,
    brand: brandOf(digits),
  };
}

function brandOf(digits: string): string | null {
  if (digits.startsWith("4")) return "Visa";
  if (/^5[1-5]/.test(digits) || /^2[2-7]/.test(digits)) return "Mastercard";
  if (/^3[47]/.test(digits)) return "American Express";
  return null;
}

export type ChargeResult =
  | { ok: true; ref: string; invoiceUrl: string | null }
  | { ok: false; reason: string };

/** חיוב הכרטיס השמור בסכום כולל מע״מ */
export async function chargeCard(
  card: { provider: string; token: string; last4: string },
  totalAgorot: number,
): Promise<ChargeResult> {
  if (card.provider !== "demo")
    return { ok: false, reason: "חברת הסליקה לא מחוברת" };
  if (totalAgorot <= 0) return { ok: true, ref: "demo_zero", invoiceUrl: null };
  if (card.last4 === DEMO_DECLINED_ON_CHARGE)
    return { ok: false, reason: "החיוב נדחה על ידי חברת האשראי" };
  return {
    ok: true,
    ref: `demo_charge_${randomBytes(8).toString("hex")}`,
    invoiceUrl: null,
  };
}
