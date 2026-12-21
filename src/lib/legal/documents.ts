import type { LegalDocument, Role } from "@prisma/client";

/**
 * המסמכים המשפטיים והגרסה הנוכחית של כל אחד.
 * הנוסח עצמו עדיין טיוטה שעורך דין צריך לכתוב ולאשר. כשנוסח משתנה באופן מהותי, מעלים כאן את הגרסה:
 * כל משתמש יתבקש לאשר מחדש בכניסה הבאה (מסך /account/terms), והאישור נשמר ב-TermsAcceptance.
 */
export const LEGAL_DOCS: Record<LegalDocument, { version: string; title: string; href: string | null }> = {
  TERMS: { version: "draft-2026-12-21", title: "תנאי השימוש לעסקים", href: "/terms" },
  SUPPLIER_TERMS: { version: "draft-2026-12-21", title: "הסכם הספקים", href: "/terms/suppliers" },
  PRIVACY: { version: "draft-2026-12-21", title: "מדיניות הפרטיות", href: "/privacy" },
  AUTHORITY: { version: "1", title: "הצהרה על הרשאה לפעול בשם העסק", href: null },
};

/** נוסח ההצהרה שבתיבת הסימון (גם היא לאישור עורך הדין) */
export const AUTHORITY_TEXT = "אני מוסמך/ת לפעול בשם העסק ולהתחייב בשמו לתנאים האלה";

/** אילו מסמכים המשתמש צריך לאשר: לפי הצד (עסק או ספק), ומנהל מצהיר גם שהוא מוסמך לחייב את העסק */
export function requiredDocs(role: Role, isManager: boolean): LegalDocument[] {
  if (role === "ADMIN") return [];
  const docs: LegalDocument[] = [role === "SUPPLIER" ? "SUPPLIER_TERMS" : "TERMS", "PRIVACY"];
  if (isManager) docs.push("AUTHORITY");
  return docs;
}

/** המסמכים שעוד לא אושרו בגרסה הנוכחית */
export function missingDocs(
  accepted: { document: LegalDocument; version: string }[],
  required: LegalDocument[],
): LegalDocument[] {
  return required.filter((doc) => !accepted.some((a) => a.document === doc && a.version === LEGAL_DOCS[doc].version));
}
