/**
 * יחידת הכמות בסל: הלקוח סופר ביחידת הבסיס (ק״ג/ליטר/יחידה), ביחידות בודדות של מוצר במשקל, בקרטונים או במשטחים.
 * המנוע תמיד עובד ביחידות בסיס, אז קרטון ומשטח מומרים לפי "כמה יחידות בקרטון/במשטח" שהלקוח הזין.
 * גודל קרטון שונה מספק לספק, לכן זה מספר של הלקוח; כשהוא לא ידוע מציעים את גודל הקרטון הנפוץ אצל הספקים.
 */
export const QUANTITY_UNITS = ["BASE", "ITEM", "CARTON", "PALLET"] as const;
export type QuantityUnitKey = (typeof QUANTITY_UNITS)[number];

/** ITEM = יחידה בודדת של מוצר שנמכר בק״ג או בליטר (למשל גוש גבינה של 5 ק״ג) */
export const PACK_UNIT_LABEL = { ITEM: "יחידה", CARTON: "קרטון", PALLET: "משטח" } as const;
export const PACK_UNIT_PLURAL = { ITEM: "יחידות", CARTON: "קרטונים", PALLET: "משטחים" } as const;

export function parseQuantityUnit(value: unknown): QuantityUnitKey {
  return QUANTITY_UNITS.includes(value as QuantityUnitKey) ? (value as QuantityUnitKey) : "BASE";
}

const round = (n: number) => Math.round(n * 1000) / 1000;

/** הכמות החודשית ביחידות בסיס; null כשחסר גודל קרטון/משטח תקין */
export function toBaseQuantity(quantity: number, unit: QuantityUnitKey, unitsPerPack: number | null): number | null {
  if (!Number.isFinite(quantity) || quantity <= 0) return null;
  if (unit === "BASE") return quantity;
  if (unitsPerPack === null || !Number.isFinite(unitsPerPack) || unitsPerPack <= 0) return null;
  return round(quantity * unitsPerPack);
}

/** הכמות כפי שהלקוח הזין אותה, מתוך הכמות ביחידות בסיס */
export function fromBaseQuantity(monthlyQuantity: number, unit: QuantityUnitKey, unitsPerPack: number | null): number {
  if (unit === "BASE" || !unitsPerPack || unitsPerPack <= 0) return monthlyQuantity;
  return round(monthlyQuantity / unitsPerPack);
}

/** גודל הקרטון הנפוץ אצל הספקים (ביחידות בסיס), להצעה ראשונה ללקוח */
export function commonCartonSize(
  offers: { packType: string | null; packSize: number; packSizeMax?: number | null }[],
): number | undefined {
  const counts = new Map<number, number>();
  for (const o of offers) {
    if (o.packType !== "CARTON" || !(o.packSize > 0) || (o.packSizeMax && o.packSizeMax > o.packSize)) continue;
    counts.set(o.packSize, (counts.get(o.packSize) ?? 0) + 1);
  }
  let best: number | undefined;
  for (const [size, n] of counts) if (best === undefined || n > counts.get(best)! || (n === counts.get(best) && size < best)) best = size;
  return best;
}
