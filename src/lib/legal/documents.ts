import type { LegalDocument, Role } from "@prisma/client";

/** נוסח ההצהרה שבתיבת הסימון (גם היא לאישור עורך הדין) */
export const AUTHORITY_TEXT =
  "אני מוסמך/ת לפעול בשם העסק ולהתחייב בשמו לתנאים האלה";

/**
 * הסכמה אחת בהרשמה של עסק: בכל פנייה שהעסק שולח, הפרטים שלו עוברים לספק שבחר.
 * בחלון הפנייה עצמו אין תיבה, רק שורה שאומרת שהשליחה היא ההסכמה לפנייה הזאת.
 */
export const CONTACT_SHARING_TEXT =
  "כשאשלח פנייה לספק, אני מאשר/ת להעביר לספק שבחרתי את שם העסק, הכתובת, איש הקשר, הטלפון, ההערות והסל, כדי שייצור איתנו קשר";

/**
 * המסמכים המשפטיים והגרסה הנוכחית של כל אחד.
 * הנוסח עצמו ב-src/content/legal (ממתין לאישור עורך הדין). כשנוסח משתנה באופן מהותי, מעלים כאן את הגרסה:
 * כל משתמש יתבקש לאשר מחדש בכניסה הבאה (מסך /account/terms), והאישור נשמר ב-TermsAcceptance.
 */
export const LEGAL_DOCS: Record<
  LegalDocument,
  {
    version: string;
    title: string;
    href: string | null;
    /** נוסח תיבת הסימון, כשהוא לא "קראתי ואני מסכים/ה ל..." */
    checkbox?: string;
  }
> = {
  TERMS: { version: "2026-12-26", title: "תנאי השימוש לעסקים", href: "/terms" },
  SUPPLIER_TERMS: {
    version: "2026-12-26",
    title: "הסכם הספקים",
    href: "/terms/suppliers",
  },
  PRIVACY: {
    version: "2026-12-26",
    title: "מדיניות הפרטיות",
    href: "/privacy",
  },
  AUTHORITY: {
    version: "1",
    title: "הצהרה על הרשאה לפעול בשם העסק",
    href: null,
    checkbox: AUTHORITY_TEXT,
  },
  CONTACT_SHARING: {
    version: "2026-12-26",
    title: "הסכמה להעברת הפרטים לספק בכל פנייה",
    href: "/privacy",
    checkbox: CONTACT_SHARING_TEXT,
  },
  PAYMENT_ANNEX: {
    version: "2026-12-26",
    title: "נספח התשלום לפי פנייה",
    href: "/terms/suppliers#annex",
  },
};

/** אילו מסמכים המשתמש צריך לאשר: לפי הצד (עסק או ספק), ומנהל מצהיר גם שהוא מוסמך לחייב את העסק */
export function requiredDocs(role: Role, isManager: boolean): LegalDocument[] {
  if (role === "ADMIN") return [];
  const docs: LegalDocument[] =
    role === "SUPPLIER"
      ? ["SUPPLIER_TERMS", "PRIVACY"]
      : ["TERMS", "PRIVACY", "CONTACT_SHARING"];
  if (isManager) docs.push("AUTHORITY");
  return docs;
}

/** המסמכים שעוד לא אושרו בגרסה הנוכחית */
export function missingDocs(
  accepted: { document: LegalDocument; version: string }[],
  required: LegalDocument[],
): LegalDocument[] {
  return required.filter(
    (doc) =>
      !accepted.some(
        (a) => a.document === doc && a.version === LEGAL_DOCS[doc].version,
      ),
  );
}
