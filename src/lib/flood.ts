/**
 * הגבלה כללית לדקה לכל כתובת IP, נגד הצפה בבקשות. רצה ב-middleware, בזיכרון של כל שרת.
 * זו שכבה ראשונה וזולה; ההגבלות החשובות (כניסה, הרשמה, AI, פניות) נשמרות במסד ומשותפות לכל השרתים.
 */
export const FLOOD_LIMITS = {
  /** דפים, תמונות ופעולות. טעינה מוקדמת של קישורים לא נספרת כאן */
  all: 600,
  /** שליחת טפסים ופעולות */
  writes: 60,
  /**
   * טעינה מוקדמת של קישורים (prefetch): כל דף טוען ברקע את דפי התפריט, 20-30 בקשות לדף.
   * נספרת בנפרד, כדי שמי שעובר מהר בין דפים (או כמה עובדים מאותו משרד) לא ייחסם
   */
  prefetch: 3000,
};

export type FloodKind = "read" | "write" | "prefetch";

/** בקשת טעינה מוקדמת של Next.js (קישור שהדפדפן טוען מראש, לא דף שהמשתמש פתח) */
export function isPrefetch(headers: Headers): boolean {
  if (headers.get("next-router-prefetch")) return true;
  const purpose = (headers.get("sec-purpose") ?? headers.get("purpose") ?? "").toLowerCase();
  return purpose.includes("prefetch");
}
const WINDOW_MS = 60_000;

const g = globalThis as unknown as {
  __flood?: Map<string, { start: number; all: number; writes: number; prefetch: number }>;
};
const buckets = (g.__flood ??= new Map());

/** מחזיר כמה שניות לחכות אם הכתובת עברה את המגבלה, אחרת 0 */
export function floodCheck(ip: string, kind: FloodKind | boolean, now = Date.now(), factor = 1): number {
  const k: FloodKind = kind === true ? "write" : kind === false ? "read" : kind;
  let b = buckets.get(ip);
  if (!b || now - b.start >= WINDOW_MS) {
    b = { start: now, all: 0, writes: 0, prefetch: 0 };
    buckets.set(ip, b);
    if (buckets.size > 50_000) {
      for (const [key, v] of buckets) if (now - v.start >= WINDOW_MS) buckets.delete(key);
    }
  }
  if (k === "prefetch") b.prefetch++;
  else b.all++;
  if (k === "write") b.writes++;
  // כל סוג נחסם רק לפי המונה שלו: עודף טעינות מוקדמות לא חוסם פתיחת דף רגילה
  const over =
    k === "prefetch"
      ? b.prefetch > FLOOD_LIMITS.prefetch * factor
      : b.all > FLOOD_LIMITS.all * factor || (k === "write" && b.writes > FLOOD_LIMITS.writes * factor);
  if (over) {
    return Math.max(1, Math.ceil((b.start + WINDOW_MS - now) / 1000));
  }
  return 0;
}

/**
 * בלי TRUSTED_IP_HEADER הכתובת לקוחה מ-X-Forwarded-For, שמבקר יכול לזייף (כתובת אחרת בכל בקשה).
 * לכן במצב הזה יש גם מגבלה משותפת לכל הבקשות יחד, פי 20 מהמגבלה לכתובת, שאי אפשר לעקוף בזיוף.
 * באתר האמיתי מגדירים TRUSTED_IP_HEADER לכותרת שהשרת המארח קובע, ואז הכתובת אמינה.
 */
export const SHARED_FACTOR = 20;
const SHARED_KEY = "*shared*";

/** בדיקת הצפה לבקשה: לפי כתובת, ובלי כותרת אמינה גם מגבלה משותפת. מחזיר שניות לחכות או 0 */
export function floodCheckRequest(headers: Headers, write: FloodKind | boolean, now = Date.now()): number {
  const trusted = !!trustedHeader();
  const ip = clientIpFrom(headers);
  const own = ip && ip !== SHARED_KEY ? floodCheck(ip, write, now) : 0;
  if (trusted) return own;
  const shared = floodCheck(SHARED_KEY, write, now, SHARED_FACTOR);
  return Math.max(own, shared);
}

/** הכתובת מכותרת שהשרת המארח קובע (ראו clientIp ב-audit.ts) */
/** הכותרת שהשרת המארח קובע ומבקר לא יכול לזייף. ב-Vercel זו x-real-ip גם בלי הגדרה */
function trustedHeader(): string | null {
  const set = process.env.TRUSTED_IP_HEADER?.trim().toLowerCase();
  if (set) return set;
  return process.env.VERCEL === "1" ? "x-real-ip" : null;
}

export function clientIpFrom(headers: Headers): string | null {
  const trusted = trustedHeader();
  if (trusted) return headers.get(trusted)?.split(",")[0]?.trim() || null;
  return headers.get("x-forwarded-for")?.split(",").at(-1)?.trim() || null;
}
