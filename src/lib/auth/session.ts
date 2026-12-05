import { jwtVerify, SignJWT } from "jose";
import { cookieOptions, hostCookieName } from "./cookie-policy";

export type Role = "CUSTOMER" | "SUPPLIER" | "ADMIN";

export interface Session {
  userId: string;
  role: Role;
  name: string;
  /** גרסת ההתחברות של המשתמש כשהעוגייה נוצרה; עוגייה עם גרסה ישנה נדחית (יציאה מכל המכשירים, שינוי סיסמה) */
  v: number;
  /** מזהה ההתחברות: נשאר זהה כשהעוגייה מתחדשת, כך שיציאה מבטלת גם את העוגיות שחודשו */
  sid?: string;
  /** מתי המשתמש הזין סיסמה (שניות). אחרי SESSION_ABSOLUTE צריך להיכנס שוב, גם אם השתמש כל הזמן */
  start?: number;
}

/** "session" במחשב, "__Host-session" באתר האמיתי ב-https (ראו cookie-policy.ts) */
export const SESSION_COOKIE = hostCookieName("session");
/** משתמש שלא נכנס 30 יום מתנתק. כל שימוש באתר מחדש את הספירה */
export const SESSION_MAX_AGE = 60 * 60 * 24 * 30;
/** גם משתמש פעיל מתבקש להזין סיסמה שוב אחרי חצי שנה */
export const SESSION_ABSOLUTE = 60 * 60 * 24 * 180;
/** העוגייה מתחדשת לכל היותר פעם ביום */
export const SESSION_RENEW_AFTER = 60 * 60 * 24;

/**
 * מנהל מערכת רואה ומשנה הכול, ולכן ההתחברות שלו קצרה: 12 שעות מהכניסה עם סיסמה וקוד, גם אם הוא פעיל כל הזמן,
 * ואחרי שעתיים בלי שימוש. עוגייה שנגנבה ממחשב של מנהל לא תעבוד למחרת.
 */
export const ADMIN_SESSION_MAX_AGE = 60 * 60 * 2;
export const ADMIN_SESSION_ABSOLUTE = 60 * 60 * 12;
export const ADMIN_SESSION_RENEW_AFTER = 60 * 15;

export function sessionLimits(role: Role) {
  return role === "ADMIN"
    ? { maxAge: ADMIN_SESSION_MAX_AGE, absolute: ADMIN_SESSION_ABSOLUTE, renewAfter: ADMIN_SESSION_RENEW_AFTER }
    : { maxAge: SESSION_MAX_AGE, absolute: SESSION_ABSOLUTE, renewAfter: SESSION_RENEW_AFTER };
}

/** הגדרות עוגיית ההתחברות: HttpOnly, SameSite=Lax, Secure בגרסה המוכנה, path=/ ובלי domain */
export const sessionCookieOptionsFor = (role: Role) => cookieOptions(sessionLimits(role).maxAge);

/** הגדרות לעוגייה של משתמש רגיל (לשימוש ישן; עדיף sessionCookieOptionsFor) */
export const sessionCookieOptions = sessionCookieOptionsFor("CUSTOMER");

const nowSeconds = () => Math.floor(Date.now() / 1000);

/** התחברות חדשה אחרי סיסמה: מזהה חדש ושעת התחלה */
export function newSession(user: { id: string; role: Role; name: string; sessionVersion: number }): Session {
  return {
    userId: user.id,
    role: user.role,
    name: user.name,
    v: user.sessionVersion,
    sid: crypto.randomUUID(),
    start: nowSeconds(),
  };
}

function secret(): Uint8Array {
  const value = process.env.SESSION_SECRET;
  if (!value || value.length < 32) throw new Error("SESSION_SECRET must be set to at least 32 characters");
  // בייצור אסור להשתמש בערך לדוגמה מהקובץ .env.example
  if (process.env.NODE_ENV === "production" && value.startsWith("change-me")) {
    throw new Error("SESSION_SECRET is still the example value; set a long random secret");
  }
  return new TextEncoder().encode(value);
}

export async function signSession(session: Session): Promise<string> {
  const { userId, role, name, v, sid, start } = session;
  return new SignJWT({ userId, role, name, v, sid, start })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${sessionLimits(role).maxAge}s`)
    .sign(secret());
}

export async function verifySession(token: string | undefined): Promise<(Session & { iat: number }) | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret());
    const { userId, role, name, v, sid, start } = payload as Partial<Session>;
    if (typeof userId !== "string" || typeof name !== "string") return null;
    if (role !== "CUSTOMER" && role !== "SUPPLIER" && role !== "ADMIN") return null;
    const iat = typeof payload.iat === "number" ? payload.iat : 0;
    const began = typeof start === "number" ? start : iat;
    if (nowSeconds() - began > sessionLimits(role).absolute) return null;
    return {
      userId,
      role,
      name,
      v: typeof v === "number" ? v : 0,
      sid: typeof sid === "string" ? sid : undefined,
      start: began,
      iat,
    };
  } catch {
    return null;
  }
}

/** עוגייה שנוצרה לפני יותר מיום מתחדשת (אותו מזהה, אותה שעת התחלה) */
export const needsRenewal = (session: { iat: number; role: Role }) =>
  nowSeconds() - session.iat > sessionLimits(session.role).renewAfter;

/** עד מתי לשמור ביטול של התחברות: עד שהיא הייתה פגה ממילא */
export function revokeUntil(session: { start?: number }): Date {
  const start = session.start ?? nowSeconds();
  return new Date((start + SESSION_ABSOLUTE + SESSION_MAX_AGE) * 1000);
}

/** האזור במערכת שכל תפקיד נכנס אליו */
export const HOME_BY_ROLE: Record<Role, string> = {
  CUSTOMER: "/customer",
  SUPPLIER: "/supplier",
  ADMIN: "/admin",
};
