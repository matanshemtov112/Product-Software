import { cache } from "react";
import { createHash } from "node:crypto";
import { servingSupplierIds } from "@/lib/coverage";
import { db } from "@/lib/db";

/**
 * השוואה בלי שמות: עסק רואה שם של ספק רק אחרי שפנה אליו, או כשהוא כבר עובד איתו.
 * עד אז הספק מוצג כ"ספק א׳", "ספק ב׳" וכו׳, כדי שהפנייה תעבור דרך האתר (והספק מחויב עליה).
 *
 * האות של כל ספק נקבעת לפי גיבוב של העסק והספק מבין הספקים שמגיעים לעסק, כך שאותו ספק נשאר "ספק ג׳"
 * בדף הסל, בדף המבצעים ובהתראות, והסדר לא מגלה מי ותיק במערכת. ספק שמגיע לעסק נוסף או יוצא משנה את האותיות.
 */

const LETTERS = ["א", "ב", "ג", "ד", "ה", "ו", "ז", "ח", "ט", "י", "כ", "ל", "מ", "נ", "ס", "ע", "פ", "צ", "ק", "ר", "ש", "ת"];

/** "ספק א׳" לאינדקס 0, ואחרי 22 ספקים "ספק 23" */
export function aliasLabel(index: number): string {
  return index < LETTERS.length ? `ספק ${LETTERS[index]}׳` : `ספק ${index + 1}`;
}

function rank(customerId: string, supplierId: string): string {
  return createHash("sha256").update(`${customerId}:${supplierId}`).digest("hex");
}

/** האותיות לפי סדר הגיבוב של כל הספקים שהעסק יכול לראות (פונקציה טהורה, לבדיקות) */
export function assignAliases(customerId: string, supplierIds: string[]): Map<string, string> {
  const sorted = [...new Set(supplierIds)].sort((a, b) => rank(customerId, a).localeCompare(rank(customerId, b)));
  return new Map(sorted.map((id, i) => [id, aliasLabel(i)]));
}

/**
 * הספקים שהעסק מכיר בשמם: פנה אליהם (פנייה, מבצע או בקשת השוואה), יש איתם מחיר מובטח,
 * או שסימן אותם כספק הנוכחי באחד הסלים.
 */
export const knownSupplierIds = cache(async (customerId: string): Promise<Set<string>> => {
  const [inquiries, matches, guarantees, baskets] = await Promise.all([
    db.negotiationRequest.findMany({ where: { customerId }, select: { supplierId: true }, distinct: ["supplierId"] }),
    db.matchRequest.findMany({ where: { customerId }, select: { supplierId: true }, distinct: ["supplierId"] }),
    db.priceGuarantee.findMany({ where: { customerId }, select: { supplierId: true }, distinct: ["supplierId"] }),
    db.basket.findMany({
      where: { customerId, currentSupplierId: { not: null } },
      select: { currentSupplierId: true },
      distinct: ["currentSupplierId"],
    }),
  ]);
  return new Set([
    ...inquiries.map((r) => r.supplierId),
    ...matches.map((r) => r.supplierId),
    ...guarantees.map((r) => r.supplierId),
    ...baskets.map((b) => b.currentSupplierId!),
  ]);
});

/** הספקים שמגיעים לעסק, לחלוקת האותיות: כך האותיות קצרות (א׳ עד ת׳) גם כשיש הרבה ספקים במערכת */
const servingIds = cache(async (customerId: string): Promise<string[]> => {
  const customer = await db.customer.findUnique({
    where: { id: customerId },
    select: { id: true, regionId: true, city: true, lat: true, lng: true },
  });
  return customer ? servingSupplierIds(customer) : [];
});

export interface SupplierNamer {
  /** השם שהעסק רואה: השם האמיתי לספק מוכר, אחרת "ספק א׳" */
  name(supplierId: string, realName: string): string;
  /** האם העסק כבר מכיר את הספק בשמו */
  known(supplierId: string): boolean;
}

/** פונקציית השמות לעסק, נטענת פעם אחת לכל בקשה */
export const supplierNamer = cache(async (customerId: string): Promise<SupplierNamer> => {
  const [known, all] = await Promise.all([knownSupplierIds(customerId), servingIds(customerId)]);
  return namerFrom(customerId, known, all);
});

/** בניית פונקציית השמות מנתונים שכבר נטענו (פונקציה טהורה, לבדיקות) */
export function namerFrom(customerId: string, known: Set<string>, allIds: string[]): SupplierNamer {
  const aliases = assignAliases(customerId, allIds);
  return {
    known: (id) => known.has(id),
    name: (id, realName) => (known.has(id) ? realName : (aliases.get(id) ?? "ספק")),
  };
}

/** משפט שמסביר למה אין שמות, ליד השוואות */
export const ANONYMOUS_NOTE = "שמות הספקים נחשפים אחרי שתשאירו פנייה. הספק יחזור אליכם ישירות.";
