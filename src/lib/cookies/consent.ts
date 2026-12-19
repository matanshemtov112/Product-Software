/**
 * הסכמה לעוגיות: מה המשתמש בחר, מתי, ולאיזו גרסה של המדיניות.
 * עוגיות הכרחיות (התחברות, אבטחה, ושמירת הבחירה הזו עצמה) לא דורשות הסכמה.
 * כל השאר נטען רק אחרי הסכמה מפורשת לקטגוריה שלו (hasConsent / ConsentGate).
 */

export const CONSENT_COOKIE = "cookie_consent";
/** מעלים את המספר כשהמדיניות משתנה מהותית (למשל נוספת קטגוריה בשימוש): כולם יישאלו שוב */
export const CONSENT_VERSION = 1;
/** אחרי חצי שנה שואלים שוב */
export const CONSENT_MAX_AGE_DAYS = 180;

export const OPTIONAL_CATEGORIES = ["preferences", "analytics", "marketing"] as const;
export type OptionalCategory = (typeof OPTIONAL_CATEGORIES)[number];

export interface Consent {
  v: number;
  /** מתי נשמרה הבחירה (ISO) */
  at: string;
  preferences: boolean;
  analytics: boolean;
  marketing: boolean;
}

export type ConsentChoice = "accept" | "reject" | "custom";

/** בונה הסכמה מבחירה: אישור הכל, דחיית הכל (מלבד הכרחיות), או בחירה לפי קטגוריה */
export function buildConsent(
  choice: ConsentChoice,
  picked: Partial<Record<OptionalCategory, boolean>> = {},
  now = new Date(),
): Consent {
  const all = choice === "accept";
  const pick = (c: OptionalCategory) => (choice === "custom" ? !!picked[c] : all);
  return {
    v: CONSENT_VERSION,
    at: now.toISOString(),
    preferences: pick("preferences"),
    analytics: pick("analytics"),
    marketing: pick("marketing"),
  };
}

export const serializeConsent = (c: Consent) => JSON.stringify(c);

/**
 * קורא את העוגייה. מחזיר null (כלומר: צריך לשאול) כשאין בחירה, כשהיא פגומה,
 * כשהיא מגרסה אחרת של המדיניות או כשעברו יותר מ-CONSENT_MAX_AGE_DAYS.
 */
export function parseConsent(raw: string | undefined | null, now = new Date()): Consent | null {
  if (!raw) return null;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!data || typeof data !== "object") return null;
  const d = data as Record<string, unknown>;
  if (d.v !== CONSENT_VERSION || typeof d.at !== "string") return null;
  const at = new Date(d.at);
  if (Number.isNaN(at.getTime()) || at.getTime() > now.getTime() + 60_000) return null;
  if (now.getTime() - at.getTime() > CONSENT_MAX_AGE_DAYS * 86_400_000) return null;
  return {
    v: CONSENT_VERSION,
    at: at.toISOString(),
    preferences: d.preferences === true,
    analytics: d.analytics === true,
    marketing: d.marketing === true,
  };
}

/** האם מותר להפעיל משהו מהקטגוריה. בלי בחירה: לא */
export const allows = (c: Consent | null, category: OptionalCategory) => !!c && c[category];
