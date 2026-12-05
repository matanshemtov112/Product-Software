/**
 * הגנת CSRF: אתר זר לא יכול לשלוח טופס או פעולה לאתר שלנו בשם משתמש מחובר.
 * הדפדפן מצרף לכל בקשת כתיבה את Origin (מאיזה אתר היא נשלחה) ואת Sec-Fetch-Site;
 * בקשה שמגיעה מאתר אחר נחסמת. (Next בודק את זה גם בפעולות שרת, ו-SameSite=Lax לא שולח את העוגייה;
 * זו שכבה נוספת שמכסה גם נתיבי API.) בלי ייבוא של Node, כי ה-middleware משתמש בזה.
 */

/**
 * נתיבים שמקבלים בקשות כתיבה מבחוץ בכוונה, בלי עוגיית התחברות:
 * הסרה בלחיצה אחת מתוך תוכנת הדואר (קישור חתום, RFC 8058).
 * נתיב חדש כזה (למשל התראה מחברת סליקה) נוסף כאן רק אם הוא מאמת את השולח בעצמו (חתימה או סוד).
 */
export const CROSS_SITE_ALLOWED = ["/api/unsubscribe"];

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

interface HeaderReader {
  get(name: string): string | null;
}

/** הכתובת שהמשתמש פתח (מאחורי שרת ביניים: x-forwarded-host) */
function expectedHost(headers: HeaderReader): string {
  return (headers.get("x-forwarded-host") ?? headers.get("host") ?? "").split(",")[0].trim().toLowerCase();
}

/** האם זו בקשת כתיבה שנשלחה מאתר אחר (ולכן צריך לחסום אותה) */
export function crossSiteWrite(method: string, pathname: string, headers: HeaderReader): boolean {
  if (SAFE_METHODS.has(method.toUpperCase())) return false;
  if (CROSS_SITE_ALLOWED.includes(pathname)) return false;
  if (headers.get("sec-fetch-site") === "cross-site") return true;
  const origin = headers.get("origin");
  // בלי Origin: לא דפדפן (למשל curl או שירות ניטור); אין לו עוגיות של המשתמש, ולכן אין כאן סכנת CSRF
  if (origin === null) return false;
  // "null": מסגרת מבודדת או קובץ מקומי. דפדפן אמיתי באתר שלנו אף פעם לא שולח את זה
  if (origin === "null") return true;
  let host: string;
  try {
    host = new URL(origin).host.toLowerCase();
  } catch {
    return true;
  }
  return host !== expectedHost(headers);
}
