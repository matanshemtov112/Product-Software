import { GUEST_COOKIE, GUEST_HOURS } from "@/lib/guest/cookie";
import { CONSENT_COOKIE, CONSENT_MAX_AGE_DAYS, type OptionalCategory } from "./consent";
import { SESSION_COOKIE } from "@/lib/auth/session";
import { PKCE_COOKIE, PKCE_MINUTES } from "@/lib/auth/supabase";
import { MFA_COOKIE, MFA_MINUTES } from "@/lib/auth/two-factor";

/**
 * רשימת כל העוגיות והשירותים החיצוניים באתר. עמוד /cookies נבנה ממנה.
 * כל עוגייה או סקריפט חדש (למשל כניסה עם Google, SMS, Supabase, סטטיסטיקה) נוסף כאן קודם,
 * עם הקטגוריה הנכונה. עוגייה שאינה הכרחית נטענת רק בתוך ConsentGate / hasConsent.
 * עוגיות התחברות של ספק התחברות (למשל sb-...-auth-token של Supabase, או עוגיית state של Google)
 * הן הכרחיות, כמו עוגיית session היום.
 */

export type CookieCategory = "essential" | OptionalCategory;

export const CATEGORY_INFO: Record<CookieCategory, { label: string; description: string }> = {
  essential: {
    label: "הכרחיות",
    description: "בלעדיהן אי אפשר להתחבר או לשמור על החשבון מאובטח. הן פועלות תמיד ולא דורשות הסכמה.",
  },
  preferences: {
    label: "העדפות",
    description: "זוכרות בחירות תצוגה, כמו סינון או תצוגה מועדפת, בין ביקורים.",
  },
  analytics: {
    label: "סטטיסטיקה",
    description: "עוזרות לנו להבין אילו דפים בשימוש כדי לשפר את האתר. רק מידע מצטבר.",
  },
  marketing: {
    label: "שיווק",
    description: "מאפשרות למדוד קמפיינים ולהציג פרסומות רלוונטיות מחוץ לאתר.",
  },
};

export interface CookieEntry {
  name: string;
  category: CookieCategory;
  purpose: string;
  duration: string;
  provider: string;
}

export const COOKIES: CookieEntry[] = [
  {
    name: SESSION_COOKIE,
    category: "essential",
    purpose: "שומרת שאתם מחוברים לחשבון. חתומה (אי אפשר לזייף אותה), נשלחת רק בחיבור מאובטח ולא נגישה לסקריפטים בדף.",
    duration: "30 יום מהשימוש האחרון (התחברות מחדש לפחות פעם בחצי שנה). למנהלי מערכת: 12 שעות לכל היותר",
    provider: "האתר",
  },
  {
    name: MFA_COOKIE,
    category: "essential",
    purpose: "שלב ביניים בכניסה עם אימות דו-שלבי, בין הסיסמה לקוד.",
    duration: `${MFA_MINUTES} דקות`,
    provider: "האתר",
  },
  {
    name: PKCE_COOKIE,
    category: "essential",
    purpose: "שלב ביניים בכניסה עם Google: קוד חד-פעמי שמוודא שהכניסה חוזרת לאותו דפדפן שהתחיל אותה.",
    duration: `${PKCE_MINUTES} דקות`,
    provider: "האתר",
  },
  {
    name: GUEST_COOKIE,
    category: "essential",
    purpose: "רק אחרי שבדקתם חשבונית בלי הרשמה: מזהה את הבדיקה, כדי שתראו את התוצאה ותוכלו להמשיך אותה אחרי הרשמה.",
    duration: `${GUEST_HOURS} שעות`,
    provider: "האתר",
  },
  {
    name: CONSENT_COOKIE,
    category: "essential",
    purpose: "זוכרת את הבחירה שלכם לגבי עוגיות, כדי לא לשאול בכל דף.",
    duration: `${CONSENT_MAX_AGE_DAYS} יום`,
    provider: "האתר",
  },
];

/** שירותים חיצוניים שהדפדפן פונה אליהם בדפים מסוימים. אינם מציבים עוגיות של האתר */
export const THIRD_PARTIES: { name: string; where: string; what: string }[] = [
  {
    name: "Cloudflare Turnstile",
    where: "טופסי הרשמה וכניסה, כשההגנה מופעלת",
    what: "בדיקה שהטופס נשלח על ידי אדם ולא על ידי בוט. חלק מאבטחת האתר, ולכן פועל בלי הסכמה.",
  },
  {
    name: "Supabase ו-Google",
    where: "כניסה עם Google או עם קוד SMS, כשהיא מופעלת",
    what: "Supabase מאמת את הזהות (חשבון Google או קוד שנשלח לנייד) ומחזיר אתכם לאתר. האתר לא שומר עוגיות של Supabase.",
  },
  {
    name: "Anthropic (Claude)",
    where: "קריאת חשבונית, בחשבון העסק או בבדיקה בלי הרשמה, והעוזר החכם",
    what: "תמונת החשבונית נשלחת לקריאה אוטומטית של השורות. האתר לא שומר את התמונה של בדיקה בלי הרשמה, רק את השורות שנקראו, ל-24 שעות. ההודעות לעוזר החכם נשלחות לעיבוד ולא נשמרות אצלנו.",
  },
  {
    name: "OpenStreetMap",
    where: "מפות מיקום ואזורי חלוקה",
    what: "הדפדפן מוריד משם את אריחי המפה. השרת שלהם רואה את כתובת ה-IP שלכם, כמו בכל טעינת תמונה.",
  },
  {
    name: "Wikimedia Commons ו-Open Food Facts",
    where: "הצעות תמונה למוצר, בצד הספק בלבד",
    what: "התמונות נטענות ישירות מהמאגרים הפתוחים האלה.",
  },
];

/** קטגוריות שיש בהן כרגע משהו באתר */
export const categoryInUse = (c: CookieCategory) => c === "essential" || COOKIES.some((k) => k.category === c);
