import { createHash, randomBytes } from "node:crypto";
import { secureCookieName } from "./cookie-policy";

/**
 * כניסה עם Google או עם קוד SMS דרך Supabase Auth.
 *
 * Supabase משמש רק לאימות הזהות (מי זה: אימייל מאומת מ-Google או נייד שקיבל קוד).
 * אחרי האימות השרת שלנו מוצא את המשתמש שלו במסד ויוצר את אותה עוגיית התחברות כמו בכניסה עם סיסמה,
 * כך שכל ההגנות נשארות: גרסת התחברות, ביטול ביציאה, מגבלות ניסיונות, אימות דו-שלבי (חובה למנהל מערכת).
 * הפנייה ל-Supabase נעשית רק מהשרת (fetch), בלי קוד Supabase בדפדפן ובלי לשמור את ההתחברות של Supabase.
 */

export interface SupabaseAuthConfig {
  url: string;
  key: string;
  google: boolean;
  phone: boolean;
}

/** ההגדרות מהסביבה. בלי כתובת ומפתח: כבוי, וכפתורי הכניסה לא מוצגים */
export function supabaseAuthConfig(env: NodeJS.ProcessEnv = process.env): SupabaseAuthConfig | null {
  const url = env.SUPABASE_URL?.trim().replace(/\/+$/, "");
  const key = env.SUPABASE_PUBLISHABLE_KEY?.trim();
  if (!url || !key || !/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url)) return null;
  const google = env.SUPABASE_AUTH_GOOGLE === "1";
  const phone = env.SUPABASE_AUTH_PHONE === "1";
  if (!google && !phone) return null;
  return { url, key, google, phone };
}

const base64url = (buf: Buffer) => buf.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

/** PKCE: סוד חד-פעמי שנשמר בעוגייה בדפדפן, ורק הגיבוב שלו נשלח ל-Supabase */
export function pkcePair(): { verifier: string; challenge: string } {
  const verifier = base64url(randomBytes(48));
  return { verifier, challenge: pkceChallenge(verifier) };
}

export const pkceChallenge = (verifier: string) => base64url(createHash("sha256").update(verifier).digest());

export const PKCE_COOKIE = secureCookieName("sb_pkce");
export const PKCE_MINUTES = 10;

export function googleAuthorizeUrl(config: SupabaseAuthConfig, redirectTo: string, challenge: string): string {
  const u = new URL(`${config.url}/auth/v1/authorize`);
  u.searchParams.set("provider", "google");
  u.searchParams.set("redirect_to", redirectTo);
  u.searchParams.set("code_challenge", challenge);
  u.searchParams.set("code_challenge_method", "s256");
  return u.toString();
}

/** הזהות שאומתה ב-Supabase */
export interface ExternalIdentity {
  authUserId: string;
  /** אימייל, רק אם Supabase מאשר שהוא מאומת */
  email: string | null;
  /** נייד בפורמט +9725XXXXXXXX, רק אם אומת בקוד */
  phone: string | null;
  accessToken: string;
}

interface GoTrueSession {
  access_token?: string;
  user?: {
    id?: string;
    email?: string;
    email_confirmed_at?: string | null;
    phone?: string;
    phone_confirmed_at?: string | null;
  };
}

export function identityFrom(body: GoTrueSession): ExternalIdentity | null {
  const user = body.user;
  if (!body.access_token || !user?.id) return null;
  const email = user.email && user.email_confirmed_at ? user.email.trim().toLowerCase() : null;
  const rawPhone = user.phone && user.phone_confirmed_at ? user.phone.replace(/\D/g, "") : "";
  return {
    authUserId: user.id,
    email,
    phone: rawPhone ? `+${rawPhone}` : null,
    accessToken: body.access_token,
  };
}

async function call(config: SupabaseAuthConfig, path: string, body: unknown, token?: string): Promise<Response> {
  return fetch(`${config.url}/auth/v1/${path}`, {
    method: "POST",
    headers: {
      apikey: config.key,
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
}

/** חוזרים מ-Google: מחליפים את הקוד (עם סוד ה-PKCE מהעוגייה) בזהות המאומתת */
export async function exchangeCode(
  config: SupabaseAuthConfig,
  code: string,
  verifier: string,
): Promise<ExternalIdentity | null> {
  try {
    const res = await call(config, "token?grant_type=pkce", { auth_code: code, code_verifier: verifier });
    if (!res.ok) return null;
    return identityFrom((await res.json()) as GoTrueSession);
  } catch {
    return null;
  }
}

/** שולח קוד SMS לנייד (+9725XXXXXXXX). Supabase שולח דרך ספק ה-SMS שהוגדר אצלו */
export async function sendPhoneOtp(config: SupabaseAuthConfig, phone: string): Promise<boolean> {
  try {
    const res = await call(config, "otp", { phone, create_user: true, channel: "sms" });
    return res.ok;
  } catch {
    return false;
  }
}

export async function verifyPhoneOtp(
  config: SupabaseAuthConfig,
  phone: string,
  token: string,
): Promise<ExternalIdentity | null> {
  try {
    const res = await call(config, "verify", { type: "sms", phone, token });
    if (!res.ok) return null;
    return identityFrom((await res.json()) as GoTrueSession);
  } catch {
    return null;
  }
}

/** אחרי שהזהות אומתה אין צורך בהתחברות של Supabase: מבטלים אותה (לא חובה שיצליח) */
export async function endSupabaseSession(config: SupabaseAuthConfig, accessToken: string): Promise<void> {
  try {
    await call(config, "logout?scope=local", {}, accessToken);
  } catch {
    // לא קריטי: ההתחברות של Supabase פגה לבד, והאתר משתמש רק בעוגייה שלו
  }
}

export interface LinkCandidate {
  id: string;
  authUserId: string | null;
  email: string;
  phone: string | null;
  phoneVerifiedAt: Date | null;
}

export type MatchResult = { user: LinkCandidate; link: boolean } | { error: "none" | "ambiguous" | "taken" };

/**
 * איזה משתמש במערכת שייך לזהות שאומתה:
 * 1. מי שכבר מקושר למשתמש הזה ב-Supabase;
 * 2. אחרת לפי אימייל מאומת (Google), או לפי נייד שאומת אצלנו בעבר (SMS). משתמש שכבר מקושר לזהות אחרת לא נלקח.
 * לא נוצר חשבון חדש: הרשמה עדיין דורשת את פרטי העסק.
 */
export function matchUser(
  identity: Pick<ExternalIdentity, "authUserId" | "email" | "phone">,
  linked: LinkCandidate | null,
  byEmail: LinkCandidate | null,
  byPhone: LinkCandidate[],
): MatchResult {
  if (linked) return { user: linked, link: false };
  if (identity.email && byEmail) {
    if (byEmail.authUserId && byEmail.authUserId !== identity.authUserId) return { error: "taken" };
    return { user: byEmail, link: true };
  }
  if (identity.phone) {
    const verified = byPhone.filter((u) => u.phoneVerifiedAt);
    if (verified.length > 1) return { error: "ambiguous" };
    const only = verified[0];
    if (only) {
      if (only.authUserId && only.authUserId !== identity.authUserId) return { error: "taken" };
      return { user: only, link: true };
    }
  }
  return { error: "none" };
}

export const EXTERNAL_ERRORS: Record<string, string> = {
  none: "לא מצאנו חשבון עם הפרטים האלה. אם עוד אין לכם חשבון, הירשמו קודם, ואחר כך תוכלו להיכנס כך.",
  ambiguous: "המספר הזה רשום ביותר מחשבון אחד. היכנסו עם אימייל וסיסמה.",
  taken: "החשבון הזה כבר מקושר לחשבון Google או לנייד אחר. היכנסו עם אימייל וסיסמה.",
  failed: "הכניסה לא הושלמה. נסו שוב.",
  off: "הכניסה הזו עוד לא הופעלה באתר.",
  blocked: "יותר מדי ניסיונות. נסו שוב מאוחר יותר.",
};
