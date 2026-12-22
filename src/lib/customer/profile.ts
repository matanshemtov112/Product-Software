import { db } from "@/lib/db";
import type { CustomerProfileSnapshot } from "@/lib/inquiries";
import { phoneVerificationEnabled } from "@/lib/phone/sms";
import { volumeRangeFor } from "./volume";

/** פרטי הקשר שהעסק יכול לערוך בחלון הפנייה, לפני שהם נשלחים לספק */
export interface ContactOverrides {
  address?: string | null;
  contactName?: string | null;
  phone?: string | null;
}

/** כל הפרטים שהלקוח מסר בהרשמה ובסל, כפי שנשלחים לספק עם הודעה */
export async function customerProfile(
  customerId: string,
  basket: {
    name: string;
    deliveriesPerMonth: number;
    monthlyVolumeMinAgorot: number | null;
    items: unknown[];
  },
  overrides: ContactOverrides = {},
): Promise<CustomerProfileSnapshot> {
  const customer = await db.customer.findUniqueOrThrow({
    where: { id: customerId },
    include: {
      region: true,
      users: {
        select: { name: true, email: true, phone: true },
        orderBy: [{ isManager: "desc" }, { createdAt: "asc" }],
        take: 1,
      },
    },
  });
  // איש הקשר: מנהל העסק (הוותיק ביותר אם יש כמה), לא חבר צוות אקראי
  const contact = customer.users[0];
  return {
    businessName: customer.businessName,
    businessType: customer.businessType,
    cuisine: customer.cuisine,
    city: customer.city,
    // הפרטים שהעסק ערך בחלון הפנייה גוברים על הפרטים מההרשמה
    address: overrides.address?.trim() || customer.address,
    region: customer.region.name,
    contactName: overrides.contactName?.trim() || contact?.name || null,
    phone: overrides.phone?.trim() || contact?.phone || null,
    email: contact?.email ?? null,
    monthlyVolume: volumeRangeFor(basket.monthlyVolumeMinAgorot)?.label ?? null,
    totalVolume: volumeRangeFor(customer.totalVolumeMinAgorot)?.label ?? null,
    deliveriesPerMonth: basket.deliveriesPerMonth,
    basketName: basket.name,
    itemCount: basket.items.length,
    customerSince: customer.createdAt.toLocaleDateString("he-IL"),
  };
}

/**
 * עסק מאומת: רק הוא יכול לשלוח פנייה (שהספק מחויב עליה).
 * צריך ח.פ. שמור, וכשאימות טלפון פעיל גם טלפון מאומת של המשתמש ששולח.
 */
export async function inquiryVerification(
  customer: { companyNumber: string | null },
  userId: string,
): Promise<{ ok: true } | { ok: false; reason: string; href: string; linkText: string }> {
  if (!customer.companyNumber) {
    return {
      ok: false,
      reason: "כדי לשלוח פנייה לספק צריך להשלים את מספר הח.פ. או העוסק של העסק. כך הספקים יודעים שהפנייה מעסק אמיתי.",
      href: "/customer/profile",
      linkText: "להשלמת הח.פ. בפרטי העסק",
    };
  }
  if (phoneVerificationEnabled()) {
    const user = await db.user.findUnique({
      where: { id: userId },
      select: { phoneVerifiedAt: true },
    });
    if (!user?.phoneVerifiedAt) {
      return {
        ok: false,
        reason: "כדי לשלוח פנייה לספק צריך לאמת את מספר הטלפון שלכם.",
        href: "/verify-phone",
        linkText: "לאימות הטלפון",
      };
    }
  }
  return { ok: true };
}

/** לכמה ספקים אפשר לשלוח פנייה מאותו סל, בתוך חלון של 30 יום */
export const MAX_SUPPLIERS_PER_BASKET = 3;
export const BASKET_WINDOW_DAYS = 30;

/** הספקים שהעסק כבר פנה אליהם מהסל הזה ב-30 הימים האחרונים */
export async function basketInquirySuppliers(basketId: string, now = new Date()): Promise<Set<string>> {
  const since = new Date(now.getTime() - BASKET_WINDOW_DAYS * 86_400_000);
  const rows = await db.negotiationRequest.findMany({
    where: { basketId, createdAt: { gte: since } },
    select: { supplierId: true },
    distinct: ["supplierId"],
  });
  return new Set(rows.map((r) => r.supplierId));
}

/** האם מותר לשלוח מהסל לספק הזה: ספק שכבר פנו אליו מהסל לא נספר שוב */
export function basketLimitReached(used: Set<string>, supplierId: string): boolean {
  return !used.has(supplierId) && used.size >= MAX_SUPPLIERS_PER_BASKET;
}

export const BASKET_LIMIT_MESSAGE = `מכל סל אפשר לשלוח פנייה לעד ${MAX_SUPPLIERS_PER_BASKET} ספקים בתוך ${BASKET_WINDOW_DAYS} יום. אפשר לחכות לתשובות מהספקים שכבר פניתם אליהם.`;
