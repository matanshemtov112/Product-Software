import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { clearCookie, cookieOptions } from "./cookie-policy";
import { MFA_COOKIE, MFA_MINUTES, mfaPendingToken } from "./two-factor";
import { newSession, SESSION_COOKIE, type Session, sessionCookieOptionsFor, signSession } from "./session";

/** יוצר עוגיית התחברות למשתמש, עם גרסת ההתחברות הנוכחית שלו */
export async function startSession(user: { id: string; role: Session["role"]; name: string; sessionVersion: number }) {
  const store = await cookies();
  store.set(SESSION_COOKIE, await signSession(newSession(user)), sessionCookieOptionsFor(user.role));
  // שלב הביניים של האימות הדו-שלבי נגמר
  if (store.get(MFA_COOKIE)) clearMfaCookie(store);
}

/** עוגיית הביניים של האימות הדו-שלבי: SameSite=Strict, כי היא נוצרת ונקראת רק בתוך האתר */
export const mfaCookieOptions = () => cookieOptions(MFA_MINUTES * 60, { sameSite: "strict" });

export function clearMfaCookie(store: { set(name: string, value: string, options: object): unknown }) {
  clearCookie(store, MFA_COOKIE, { sameSite: "strict" });
}

export function clearSessionCookie(store: { set(name: string, value: string, options: object): unknown }) {
  clearCookie(store, SESSION_COOKIE);
}

/** אחרי סיסמה נכונה למשתמש עם אימות דו-שלבי: שומר אישור זמני ועובר למסך הקוד */
export async function beginMfa(user: { id: string; sessionVersion: number }): Promise<never> {
  const store = await cookies();
  store.set(MFA_COOKIE, await mfaPendingToken(user), mfaCookieOptions());
  redirect("/login/verify");
}
