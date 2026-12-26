import { cache } from "react";
import { db } from "@/lib/db";
import { shekels } from "@/lib/format";
import { effectiveKosher, kosherText } from "@/lib/kosher";

/** מה הלקוח צריך לדעת על כל ספק בהצעה: מינימום הזמנה ואיפה הוא עובד */
export interface SupplierFacts {
  minOrderAgorot: number;
  areaText: string;
  /** הכשרות הכללית של הספק, למשל "כשר למהדרין · בד״ץ"; null = לא סימן */
  kosherText: string | null;
  /** רמת הכשרות בלבד, בלי הגוף המכשיר (לספק שהעסק עוד לא מכיר בשמו) */
  kosherLevelText: string | null;
  /** יש מוצרים שסומנו בכשרות שונה מהכללית */
  kosherMixed: boolean;
}

const km = (n: number) => n.toLocaleString("he-IL", { maximumFractionDigits: 1 });

/** שמות ברירת המחדל שהמפה נותנת לאזור חדש: לא מוסיפים אותם לטקסט ("עד 15 ק״מ מאזור על המפה") */
const DEFAULT_AREA_LABELS = new Set(["אזור על המפה", "אזור משורטט"]);

/** אזור העבודה של ספק במילים: העיגולים שסימן על המפה, ואם לא סימן, האזורים הכלליים */
export function areaText(
  areas: { label: string; radiusKm: number; shape?: "CIRCLE" | "POLYGON" }[],
  regions: string[],
): string {
  if (areas.length > 0) {
    const sorted = [...areas].sort((a, b) => b.radiusKm - a.radiusKm);
    const shown = sorted.slice(0, 3).map((a) => {
      const named = !DEFAULT_AREA_LABELS.has(a.label.trim());
      if (a.shape === "POLYGON")
        return named ? (a.label.startsWith("אזור") ? a.label : `אזור ${a.label}`) : "אזור משורטט על המפה";
      return named ? `עד ${km(a.radiusKm)} ק״מ מ${a.label}` : `עד ${km(a.radiusKm)} ק״מ מנקודה על המפה`;
    });
    const more = sorted.length > 3 ? ` ועוד ${sorted.length - 3} אזורים` : "";
    return shown.join(", ") + more;
  }
  if (regions.length > 0) return regions.join(", ");
  return "לא הוגדר";
}

/** נטען פעם אחת לכל ספק בכל עמוד, גם כשהוא מופיע בכמה הצעות */
export const supplierFacts = cache(async (supplierId: string): Promise<SupplierFacts | null> => {
  const s = await db.supplier.findUnique({
    where: { id: supplierId },
    select: {
      minOrderAgorot: true,
      kosherDefault: true,
      kosherAuthority: true,
      _count: { select: { offers: { where: { archivedAt: null, kosher: { not: null } } } } },
      deliveryAreas: { select: { label: true, radiusKm: true, shape: true } },
      deliveryZones: { select: { region: { select: { name: true } } } },
    },
  });
  if (!s) return null;
  return {
    minOrderAgorot: s.minOrderAgorot,
    kosherText: kosherText(effectiveKosher({ kosher: null }, s)),
    kosherLevelText: kosherText({ level: effectiveKosher({ kosher: null }, s).level, authority: null }),
    kosherMixed: s._count.offers > 0,
    areaText: areaText(
      s.deliveryAreas,
      s.deliveryZones.map((z) => z.region.name),
    ),
  };
});

/** הטקסט במקום אזור העבודה לספק אנונימי: שמות של אזורים על המפה יכולים לזהות ספק קטן */
export const ANONYMOUS_AREA_TEXT = "מגיע אליכם";

/**
 * הפרטים לספק שהעסק עוד לא פנה אליו: בלי אזור עבודה בשמות ובלי הגוף המכשיר,
 * כדי שאי אפשר יהיה לזהות את הספק לפני הפנייה.
 */
export function anonymousFacts(facts: SupplierFacts): SupplierFacts {
  return { ...facts, areaText: ANONYMOUS_AREA_TEXT, kosherText: facts.kosherLevelText };
}

export function minOrderText(agorot: number) {
  return agorot > 0 ? `${shekels(agorot)} להזמנה` : "אין מינימום";
}

const day = (iso: string) =>
  new Date(iso).toLocaleDateString("he-IL", {
    timeZone: "Asia/Jerusalem",
    day: "numeric",
    month: "numeric",
    year: "numeric",
  });

/**
 * עד מתי ההצעה בתוקף: התאריך המוקדם ביותר שבו אחד המחירים בהצעה נגמר (מבצע או מחיר עם תוקף).
 * מחירון קבוע אין לו תאריך סיום.
 */
export function validityText(lines: { priceKind?: string; priceValidTo?: string | null }[]) {
  const ends = lines.filter((l) => l.priceValidTo).sort((a, b) => a.priceValidTo!.localeCompare(b.priceValidTo!));
  if (ends.length === 0) return "מחירון קבוע, בלי תאריך סיום";
  const first = ends[0];
  const date = day(first.priceValidTo!);
  if (ends.length === lines.length) return `המחירים בתוקף עד ${date}`;
  const what = first.priceKind === "PROMOTION" ? "מבצע" : "מחיר מובטח";
  return `${what} על חלק מהמוצרים עד ${date}, שאר המחירים קבועים`;
}
