import { db } from "@/lib/db";

/**
 * הכנה למנויים. בתקופת ההשקה המערכת חינמית לכולם: כל עוד PAYWALL_ACTIVE לא מוגדר ל-"1",
 * כל האפשרויות פתוחות לכל ספק. כשמפעילים תשלום, אפשרות שמסומנת כאן כ"למנויים" נפתחת רק לספק
 * עם מנוי פעיל (טבלת Subscription: plan מהרשימה, renewsAt בעתיד או ריק).
 */
export const FEATURES = {
  /** ביקוש באזור: אילו מוצרים עסקים באזור מחפשים */
  demandInsights: { label: "ביקוש באזור", plans: ["Pro", "Enterprise"] },
  /** עוזר ה-AI לספק. נפתח בתשלום רק כשמנהל המערכת מפעיל "עוזר AI בתשלום" (ראו billing/ai.ts) */
  supplierAssistant: { label: "עוזר AI לספק", plans: ["Pro", "Enterprise"] },
  /** עוזר ה-AI למסעדה (מנוי פרימיום לעסקים) */
  customerAssistant: { label: "עוזר AI למסעדה", plans: ["Premium"] },
} as const;

export type Feature = keyof typeof FEATURES;

export function paywallActive(env: Record<string, string | undefined> = process.env): boolean {
  return env.PAYWALL_ACTIVE === "1";
}

export interface SubscriptionRow {
  plan: string;
  renewsAt: Date | null;
}

/** האם לספק יש גישה לאפשרות (פונקציה טהורה, לבדיקות) */
export function allows(feature: Feature, subscriptions: SubscriptionRow[], active: boolean, now = new Date()): boolean {
  if (!active) return true;
  const plans: readonly string[] = FEATURES[feature].plans;
  return subscriptions.some((s) => plans.includes(s.plan) && (s.renewsAt === null || s.renewsAt > now));
}

/** מנוי פעיל של עסק (מסעדה) לאפשרות, בלי קשר למתג התשלום */
export async function customerSubscribed(customerId: string, feature: Feature, now = new Date()): Promise<boolean> {
  const subscriptions = await db.subscription.findMany({
    where: { customerId },
    select: { plan: true, renewsAt: true },
  });
  return allows(feature, subscriptions, true, now);
}

/** מנוי פעיל של ספק לאפשרות, בלי קשר למתג התשלום */
export async function supplierSubscribed(supplierId: string, feature: Feature, now = new Date()): Promise<boolean> {
  const subscriptions = await db.subscription.findMany({
    where: { supplierId },
    select: { plan: true, renewsAt: true },
  });
  return allows(feature, subscriptions, true, now);
}

export async function supplierCanUse(supplierId: string, feature: Feature, now = new Date()): Promise<boolean> {
  if (!paywallActive()) return true;
  const subscriptions = await db.subscription.findMany({
    where: { supplierId },
    select: { plan: true, renewsAt: true },
  });
  return allows(feature, subscriptions, true, now);
}
