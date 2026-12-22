/**
 * פניות כמקור הכנסה: כל פנייה של עסק לספק היא "ליד" שהספק מחויב עליו לפי שווי הסל.
 * בשלב הזה רק סופרים ושומרים (בלי גבייה). המחיר לכל פנייה ייקבע בהמשך.
 *
 * STUB: החתימות כאן הן החוזה בין חלקי הקוד. סוכן ה-leads ממלא את הגוף.
 */

/** גרסת נוסח ההסכמה בחלון הפנייה; משתנה כשהנוסח משתנה */
export const CONSENT_VERSION = "2026-12-22";

/** נוסח ההסכמה שהעסק מסמן לפני שליחת פנייה */
export const CONSENT_TEXT =
  "אני מאשר/ת להעביר לספק שבחרתי את שם העסק, הכתובת, איש הקשר, הטלפון, ההערות והסל, כדי שייצור איתנו קשר.";

export type LeadEventKind =
  | "FORM_OPENED"
  | "SENT"
  | "SUPPLIER_OPENED"
  | "SUPPLIER_CALL"
  | "SUPPLIER_WHATSAPP"
  | "SUPPLIER_EMAIL"
  | "CUSTOMER_CONFIRMED_YES"
  | "CUSTOMER_CONFIRMED_NO";

export interface LeadEventInput {
  kind: LeadEventKind;
  supplierId: string;
  customerId?: string | null;
  inquiryId?: string | null;
  basketId?: string | null;
  /** פרט נוסף, למשל "deal" */
  via?: string | null;
}

/** רישום אירוע במשפך. לא זורק שגיאה: מעקב לא אמור לשבור דף */
export async function recordLeadEvent(event: LeadEventInput): Promise<void> {
  void event;
}

/** האם הספק מקבל עכשיו פנייה בשווי הזה (תקרה חודשית, שווי סל מינימלי) */
export async function leadGate(
  supplierId: string,
  valueAgorot: number,
): Promise<{ ok: true } | { ok: false; reason: string }> {
  void supplierId;
  void valueAgorot;
  return { ok: true };
}

/** יצירת רשומת הליד לפנייה שנשלחה: שווי, הסכמה, והאם נספרת לחיוב (כפילות, לקוח קיים) */
export async function createLead(
  inquiryId: string,
  input: { valueAgorot: number; consentAt: Date; consentVersion: string },
): Promise<void> {
  void inquiryId;
  void input;
}

/** תשובת העסק לשאלה "הספק יצר איתכם קשר?" */
export async function confirmContact(inquiryId: string, customerId: string, contacted: boolean): Promise<void> {
  void inquiryId;
  void customerId;
  void contacted;
}

/** האם לשאול את העסק עכשיו "הספק יצר איתכם קשר?" (48 שעות אחרי השליחה, ועוד לא ענה) */
export async function shouldAskContact(inquiryId: string): Promise<boolean> {
  void inquiryId;
  return false;
}
