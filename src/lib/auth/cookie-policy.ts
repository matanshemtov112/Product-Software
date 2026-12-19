/**
 * הגדרות משותפות לכל עוגיות ההתחברות (בלי ייבוא של Node, כי גם ה-middleware משתמש בזה).
 *
 * - HttpOnly: סקריפט בדף לא יכול לקרוא את העוגייה, גם אם תימצא פרצת XSS.
 * - Secure בגרסה המוכנה (production): הדפדפן שולח את העוגייה רק בחיבור מאובטח (וגם ל-localhost).
 * - SameSite: אתר זר לא יכול לשלוח טופס בשם המשתמש המחובר.
 * - באתר האמיתי ב-https (FORCE_HTTPS=1 או APP_URL שמתחיל ב-https) השם מתחיל ב-__Host-:
 *   הדפדפן מקבל את העוגייה רק מהאתר עצמו, רק ב-https, רק לכל האתר (path=/) ובלי domain,
 *   כך שתת-דומיין או רשת לא מאובטחת לא יכולים לשתול או לדרוס עוגיית התחברות.
 */
export const secureCookies = () => process.env.NODE_ENV === "production";

export const httpsSite = () =>
  secureCookies() && (process.env.FORCE_HTTPS === "1" || (process.env.APP_URL ?? "").startsWith("https://"));

/** שם עוגייה לכל האתר: עם __Host- באתר האמיתי */
export const hostCookieName = (base: string) => (httpsSite() ? `__Host-${base}` : base);

/** שם עוגייה לנתיב מסוים (לא יכולה לקבל __Host-, שמחייב path=/): עם __Secure- באתר האמיתי */
export const secureCookieName = (base: string) => (httpsSite() ? `__Secure-${base}` : base);

export interface CookieOptions {
  httpOnly: true;
  sameSite: "lax" | "strict";
  secure: boolean;
  path: string;
  maxAge: number;
}

export function cookieOptions(maxAge: number, opts: { sameSite?: "lax" | "strict"; path?: string } = {}): CookieOptions {
  return {
    httpOnly: true,
    sameSite: opts.sameSite ?? "lax",
    secure: secureCookies() || httpsSite(),
    path: opts.path ?? "/",
    maxAge,
  };
}

/**
 * מחיקת עוגייה. cookies().delete של Next לא שולח Secure, והדפדפן מסרב למחוק בלעדיו עוגייה שמתחילה ב-__Host-;
 * לכן "מוחקים" בכתיבה של ערך ריק שפג מיד, עם אותן הגדרות.
 */
export function expiredCookie(opts: { sameSite?: "lax" | "strict"; path?: string } = {}) {
  return { ...cookieOptions(0, opts), expires: new Date(0) };
}

interface CookieWriter {
  set(name: string, value: string, options: object): unknown;
}

export function clearCookie(store: CookieWriter, name: string, opts: { sameSite?: "lax" | "strict"; path?: string } = {}) {
  store.set(name, "", expiredCookie(opts));
}
