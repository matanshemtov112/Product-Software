/**
 * חיוב ספקים לפי פנייה (נספח א׳ בהסכם הספקים).
 * כבוי עד שמתחילים לגבות: BILLING_ACTIVE=1 וחברת סליקה מוגדרת (BILLING_PROVIDER). כל עוד הוא כבוי, הספקים
 * לא נחסמים, לא נגבה כלום, ועמוד "חיוב ותשלום" רק מסביר שבפיילוט אין תשלום.
 */

const VAT_RATE = 0.18;

export type BillingProviderName = "demo";

/** חברת הסליקה שמחוברת. "demo" רק מחוץ לייצור, או בייצור כשמבקשים במפורש (לבדיקות) */
export function billingProvider(
  env: Record<string, string | undefined> = process.env,
): BillingProviderName | null {
  if (env.BILLING_PROVIDER === "demo") return "demo";
  return null;
}

export function billingActive(
  env: Record<string, string | undefined> = process.env,
): boolean {
  return env.BILLING_ACTIVE === "1" && billingProvider(env) !== null;
}

/** החיוב של חודש קודם נעשה מהיום הזה בחודש, אחרי שחלון הערעור (7 ימים) של כל הפניות נסגר */
export const CHARGE_DAY = 8;
/** כמה ניסיונות חיוב, ובאיזה מרווח */
export const MAX_ATTEMPTS = 3;
export const RETRY_DAYS = 3;

/** מספר ימים ממשתנה סביבה; ריק או לא תקין = ברירת המחדל (שורה ריקה בקובץ ההגדרות לא תבטל את תקופת החינם) */
function daysFromEnv(raw: string | undefined, fallback: number): number {
  if (raw === undefined || raw.trim() === "") return fallback;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

/** כמה ימים חיוב יכול להישאר לא משולם לפני שהספק מפסיק לקבל פניות (נספח א׳.6) */
export function graceDays(
  env: Record<string, string | undefined> = process.env,
): number {
  return daysFromEnv(env.BILLING_GRACE_DAYS, 7);
}

/** כמה ימים חינם מקבל ספק חדש מרגע אישור ההצטרפות (נספח א׳.2) */
export function freeDays(
  env: Record<string, string | undefined> = process.env,
): number {
  return daysFromEnv(env.BILLING_FREE_DAYS, 30);
}

/** תאריך סוף תקופת החינם לתצוגה, בשעון ישראל */
export function freeUntilLabel(d: Date): string {
  return d.toLocaleDateString("he-IL", {
    timeZone: "Asia/Jerusalem",
    day: "numeric",
    month: "numeric",
    year: "numeric",
  });
}

/** סוף תקופת החינם לספק שאושר עכשיו */
export function freeUntilFrom(approvedAt: Date, days = freeDays()): Date {
  return new Date(approvedAt.getTime() + days * 86_400_000);
}

export function inFreePeriod(
  freeUntil: Date | null | undefined,
  now = new Date(),
): boolean {
  return Boolean(freeUntil && freeUntil.getTime() > now.getTime());
}

/**
 * האם ספק מקבל פניות ומוצג בהשוואה מבחינת החיוב: מצב תקין, או בתוך תקופת החינם
 * (גם בלי נספח וכרטיס). ספק עם חוב חסום תמיד.
 */
export function billingAllowsLeads(
  supplier: {
    billingStatus: "NOT_READY" | "OK" | "OVERDUE";
    freeUntil: Date | null;
  },
  now = new Date(),
): boolean {
  if (supplier.billingStatus === "OK") return true;
  return (
    supplier.billingStatus === "NOT_READY" &&
    inFreePeriod(supplier.freeUntil, now)
  );
}

export interface PriceTier {
  /** עד שווי סל חודשי (כולל), באגורות; null = מעל המדרגה הקודמת */
  upToAgorot: number | null;
  priceAgorot: number;
}

/**
 * טבלת המחירים לפנייה (נספח א׳.4), ממשתנה הסביבה LEAD_PRICE_TABLE בשקלים, לפני מע״מ:
 * "5000:40,15000:60,*:90" = סל עד 5,000 ₪ - 40 ₪, עד 15,000 ₪ - 60 ₪, מעל - 90 ₪.
 * בלי טבלה (או טבלה לא תקינה) אין מחיר, והפניות נשמרות בלי מחיר.
 */
export function parsePriceTable(raw: string | undefined): PriceTier[] | null {
  if (!raw?.trim()) return null;
  const tiers: PriceTier[] = [];
  for (const part of raw.split(",")) {
    const [limit, price] = part.split(":").map((x) => x.trim());
    const priceNum = Number(price);
    if (!limit || !Number.isFinite(priceNum) || priceNum < 0) return null;
    if (limit === "*")
      tiers.push({ upToAgorot: null, priceAgorot: Math.round(priceNum * 100) });
    else {
      const limitNum = Number(limit);
      if (!Number.isFinite(limitNum) || limitNum <= 0) return null;
      tiers.push({
        upToAgorot: Math.round(limitNum * 100),
        priceAgorot: Math.round(priceNum * 100),
      });
    }
  }
  const open = tiers.filter((t) => t.upToAgorot === null);
  if (open.length !== 1 || tiers[tiers.length - 1].upToAgorot !== null)
    return null;
  for (let i = 1; i < tiers.length - 1; i++)
    if (tiers[i].upToAgorot! <= tiers[i - 1].upToAgorot!) return null;
  return tiers;
}

export function priceTable(
  env: Record<string, string | undefined> = process.env,
) {
  return parsePriceTable(env.LEAD_PRICE_TABLE);
}

/** המחיר לפנייה לפי שווי הסל החודשי; null כשאין טבלת מחירים */
export function leadPrice(
  valueAgorot: number,
  table: PriceTier[] | null = priceTable(),
): number | null {
  if (!table) return null;
  return (
    table.find((t) => t.upToAgorot === null || valueAgorot <= t.upToAgorot) ??
    table[table.length - 1]
  ).priceAgorot;
}

export function withVat(amountAgorot: number) {
  const vatAgorot = Math.round(amountAgorot * VAT_RATE);
  return { amountAgorot, vatAgorot, totalAgorot: amountAgorot + vatAgorot };
}

/** הכרטיס פג בסוף חודש התוקף שלו */
export function cardExpired(
  card: { expMonth: number; expYear: number },
  now = new Date(),
): boolean {
  const endOfMonth = new Date(Date.UTC(card.expYear, card.expMonth, 1));
  return now.getTime() >= endOfMonth.getTime();
}

/**
 * מצב החיוב של הספק: NOT_READY בלי אישור נספח או בלי כרטיס בתוקף; OVERDUE כשיש חיוב שנכשל
 * ועבר זמן החסד; אחרת OK.
 */
export function billingState(input: {
  annexAccepted: boolean;
  card: { expMonth: number; expYear: number } | null;
  oldestUnpaidFailedAt: Date | null;
  now?: Date;
  graceDays?: number;
}): "NOT_READY" | "OK" | "OVERDUE" {
  const now = input.now ?? new Date();
  if (!input.annexAccepted || !input.card || cardExpired(input.card, now))
    return "NOT_READY";
  const grace = (input.graceDays ?? graceDays()) * 86_400_000;
  if (
    input.oldestUnpaidFailedAt &&
    now.getTime() - input.oldestUnpaidFailedAt.getTime() > grace
  )
    return "OVERDUE";
  return "OK";
}

/** ההודעה לספק על מה חסר, כשהחיוב פעיל */
export const BILLING_STATUS_MESSAGE = {
  NOT_READY:
    "כדי לקבל פניות צריך לאשר את נספח התשלום ולהזין כרטיס אשראי בתוקף.",
  OVERDUE:
    "החיוב האחרון לא עבר. עד שהוא יוסדר לא תקבלו פניות חדשות ולא תוצגו בהשוואות.",
} as const;
