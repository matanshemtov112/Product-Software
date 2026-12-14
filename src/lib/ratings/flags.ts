/**
 * מתגים של מערכת הדירוג.
 *
 * - STAR_RATINGS=1: שלב 3, דירוג כוכבים + תגיות מהירות בשאלה שאחרי ההזמנה הראשונה.
 *   מוכן אבל כבוי. גם כשהוא דולק, הכוכבים והטקסט מגיעים רק לצוות הפלטפורמה ולא מתפרסמים.
 * - LEGACY_REVIEWS=1: מחזיר את מערכת הביקורות הישנה (8 ציונים, כוכבים בהשוואות ובחישוב ההמלצות).
 *   מוסתרת כברירת מחדל; הנתונים נשמרים במסד.
 */
export function starRatingsEnabled() {
  return process.env.STAR_RATINGS === "1";
}

export function legacyReviewsEnabled() {
  return process.env.LEGACY_REVIEWS === "1";
}

/** תגיות מהירות לשלב 3 */
export const FEEDBACK_TAGS = [
  "הגיע בזמן",
  "איחור באספקה",
  "המחיר כמו שסוכם",
  "המחיר היה גבוה יותר",
  "חסרו מוצרים",
  "איכות טובה",
  "איכות לא טובה",
  "שירות טוב",
] as const;

export const PROMISE_LABEL = { YES: "כן", PARTIAL: "חלקית", NO: "לא" } as const;
