import { db } from "@/lib/db";

/**
 * מניעת ספק שנרשם כעסק כדי לראות מחירי מתחרים.
 * ח.פ. של ספק רשום חוסם את ההרשמה. טלפון של ספק, או מייל בדומיין העסקי של ספק, מסמנים את העסק לבדיקה של צוות הפלטפורמה.
 * ספק שרוצה לקנות מספקים אחרים עושה את זה מהחשבון שלו ("קנייה מספקים"), שם מחירי המתחרים על המוצרים שלו מוסתרים.
 */

export const SUPPLIER_NUMBER_MESSAGE =
  'הח.פ. הזה רשום אצלנו כספק. ספק שרוצה לקנות מספקים אחרים עושה את זה מתוך חשבון הספק, בעמוד "קנייה מספקים".';

/** טלפון לספרות בלבד, בפורמט ישראלי מקומי (972... הופך ל-0...) */
export function normalPhone(value: string | null | undefined): string | null {
  const digits = (value ?? "").replace(/\D/g, "");
  const local = digits.startsWith("972") ? `0${digits.slice(3)}` : digits;
  return local.length >= 9 ? local : null;
}

/** דומיינים של מייל פרטי, שהרבה עסקים שונים חולקים, ולכן לא מעידים על קשר לספק */
const PUBLIC_DOMAINS = new Set([
  "gmail.com",
  "googlemail.com",
  "walla.co.il",
  "walla.com",
  "hotmail.com",
  "outlook.com",
  "live.com",
  "yahoo.com",
  "icloud.com",
  "me.com",
  "012.net.il",
  "netvision.net.il",
  "bezeqint.net",
  "zahav.net.il",
  "proton.me",
  "protonmail.com",
]);

export const businessDomain = (email: string | null | undefined) => {
  const domain = email?.split("@")[1]?.trim().toLowerCase();
  return domain && !PUBLIC_DOMAINS.has(domain) ? domain : null;
};

export const VERIFIED_PHONE_MESSAGE =
  "המספר הזה כבר מאומת בחשבון מסוג אחר במערכת. אם לדעתכם זו טעות, פנו לצוות הפלטפורמה.";

/** האם הטלפון כבר מאומת אצל משתמש של ספק (side="supplier") או של עסק (side="customer") */
export async function phoneVerifiedOn(side: "supplier" | "customer", phone: string | null | undefined) {
  const local = normalPhone(phone);
  if (!local) return false;
  const users = await db.user.findMany({
    where: {
      phoneVerifiedAt: { not: null },
      phone: { not: null },
      ...(side === "supplier" ? { supplierId: { not: null } } : { customerId: { not: null }, supplierId: null }),
    },
    select: { phone: true },
  });
  return users.some((u) => normalPhone(u.phone) === local);
}

export interface IdentityCheck {
  /** ההרשמה נחסמת עם ההודעה הזו */
  block?: string;
  /** ההרשמה עוברת, אבל העסק מסומן לבדיקה */
  suspect?: { reason: string; supplierIds: string[] };
}

/** בדיקת עסק חדש (או עסק שמשלים ח.פ.) מול כל הספקים הרשומים */
export async function checkCustomerIdentity(input: {
  companyNumber: string | null;
  phone?: string | null;
  email?: string | null;
}): Promise<IdentityCheck> {
  if (input.companyNumber) {
    const supplier = await db.supplier.findUnique({
      where: { companyNumber: input.companyNumber },
      select: { id: true },
    });
    if (supplier) return { block: SUPPLIER_NUMBER_MESSAGE };
  }
  if (await phoneVerifiedOn("supplier", input.phone)) return { block: VERIFIED_PHONE_MESSAGE };
  const phone = normalPhone(input.phone);
  const domain = businessDomain(input.email);
  if (!phone && !domain) return {};
  const suppliers = await db.supplier.findMany({
    select: {
      id: true,
      companyName: true,
      contactPhone: true,
      whatsappPhone: true,
      contactEmail: true,
      users: { select: { phone: true, email: true } },
    },
  });
  const reasons: string[] = [];
  const ids = new Set<string>();
  for (const s of suppliers) {
    const phones = [s.contactPhone, s.whatsappPhone, ...s.users.map((u) => u.phone)].map(normalPhone);
    if (phone && phones.includes(phone)) {
      reasons.push(`הטלפון שייך לספק ${s.companyName}`);
      ids.add(s.id);
    }
    const domains = [s.contactEmail, ...s.users.map((u) => u.email)].map(businessDomain);
    if (domain && domains.includes(domain)) {
      reasons.push(`המייל בדומיין של הספק ${s.companyName} (${domain})`);
      ids.add(s.id);
    }
  }
  return reasons.length ? { suspect: { reason: [...new Set(reasons)].join("; "), supplierIds: [...ids] } } : {};
}
