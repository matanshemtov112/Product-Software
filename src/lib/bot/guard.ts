import { serverSecret } from "@/lib/auth/server-secret";
import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * הגנה מבוטים בטפסים ציבוריים (הרשמה, שכחתי סיסמה), בלי תמונות לסמן:
 * 1. שדה מלכודת מוסתר: אדם לא רואה אותו, בוט ממלא.
 * 2. חותמת זמן חתומה: טופס שנשלח תוך פחות משלוש שניות מהטעינה, או בלי חותמת, נדחה.
 * 3. אם מוגדרים TURNSTILE_SITE_KEY ו-TURNSTILE_SECRET_KEY: בדיקת "אני לא רובוט" שקופה של Cloudflare.
 */

export const HONEYPOT_FIELD = "website";
export const STAMP_FIELD = "formStamp";
const MAX_AGE_MS = 24 * 60 * 60 * 1000;
export const BOT_MESSAGE =
  "לא הצלחנו לאשר שהטופס נשלח על ידי אדם. רעננו את הדף ונסו שוב.";

const sign = (value: string) =>
  createHmac("sha256", serverSecret())
    .update(`form-stamp:${value}`)
    .digest("base64url");

export function formStamp(now = Date.now()): string {
  const ts = String(now);
  return `${ts}.${sign(ts)}`;
}

/** שניות מאז שהטופס נטען, או null אם החותמת חסרה, מזויפת או ישנה מדי */
export function stampAgeSeconds(
  stamp: unknown,
  now = Date.now(),
): number | null {
  if (typeof stamp !== "string") return null;
  const [ts, sig] = stamp.split(".");
  if (!ts || !sig || !/^\d{10,16}$/.test(ts)) return null;
  const expected = Buffer.from(sign(ts));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !timingSafeEqual(expected, given))
    return null;
  const age = now - Number(ts);
  if (age < 0 || age > MAX_AGE_MS) return null;
  return age / 1000;
}

export function turnstileSiteKey(): string | null {
  return process.env.TURNSTILE_SITE_KEY && process.env.TURNSTILE_SECRET_KEY
    ? process.env.TURNSTILE_SITE_KEY
    : null;
}

async function turnstileOk(
  token: unknown,
  ip: string | null,
): Promise<boolean> {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret || !process.env.TURNSTILE_SITE_KEY) return true;
  if (typeof token !== "string" || !token) return false;
  try {
    const body = new URLSearchParams({ secret, response: token });
    if (ip) body.set("remoteip", ip);
    const res = await fetch(
      "https://challenges.cloudflare.com/turnstile/v0/siteverify",
      {
        method: "POST",
        body,
        signal: AbortSignal.timeout(8000),
      },
    );
    const data = (await res.json()) as { success?: boolean };
    return data.success === true;
  } catch (e) {
    // אם Cloudflare לא זמין לא חוסמים אנשים אמיתיים; שאר ההגנות (מלכודת, זמן, הגבלת קצב) עדיין פועלות
    console.error("turnstile verify failed", e);
    return true;
  }
}

/** מחזיר סיבה לחסימה, או null אם נראה כמו אדם */
export async function botReason(
  form: FormData,
  {
    minSeconds = 3,
    ip = null,
  }: { minSeconds?: number; ip?: string | null } = {},
): Promise<"honeypot" | "stamp" | "too_fast" | "turnstile" | null> {
  const trap = form.get(HONEYPOT_FIELD);
  if (typeof trap === "string" && trap.trim() !== "") return "honeypot";
  const age = stampAgeSeconds(form.get(STAMP_FIELD));
  if (age === null) return "stamp";
  if (age < minSeconds) return "too_fast";
  if (!(await turnstileOk(form.get("cf-turnstile-response"), ip)))
    return "turnstile";
  return null;
}
