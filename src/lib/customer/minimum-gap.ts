/**
 * סל קטן ממינימום ההזמנה: כמה כל אספקה שווה היום, כמה חסר עד שהספק הקרוב ביותר יתאים,
 * וכמה אספקות בחודש היו מספיקות כדי שההזמנה תעבור את המינימום. בלי גישה למסד.
 */
export interface BelowMinimumSupplier {
  minOrderAgorot: number;
  /** הסל אצל הספק בחודש, בלי משלוחים */
  productsAgorot: number;
}

export interface MinimumGap {
  /** כמה ספקים לא מוצגים בגלל המינימום */
  count: number;
  /** הסל לאספקה אצל הספק הקרוב ביותר למינימום */
  perDeliveryAgorot: number;
  /** המינימום של הספק הזה */
  minOrderAgorot: number;
  /** כמה להוסיף לכל אספקה כדי שלפחות ספק אחד יתאים */
  missingAgorot: number;
  lowestMinAgorot: number;
  highestMinAgorot: number;
  /** כמה אספקות בחודש לכל היותר כדי שהספק הקרוב יתאים בלי להוסיף מוצרים; null אם גם אחת לא מספיקה */
  deliveriesThatFit: number | null;
}

export function minimumGap(suppliers: BelowMinimumSupplier[], deliveriesPerMonth: number): MinimumGap | null {
  const deliveries = Math.max(1, deliveriesPerMonth);
  const gaps = suppliers
    .filter((s) => s.minOrderAgorot > 0)
    .map((s) => {
      const perDelivery = s.productsAgorot / deliveries;
      return { ...s, perDelivery, missing: Math.max(0, s.minOrderAgorot - perDelivery) };
    })
    .sort((a, b) => a.missing - b.missing);
  const closest = gaps[0];
  if (!closest) return null;
  const fit = Math.floor(closest.productsAgorot / closest.minOrderAgorot);
  return {
    count: gaps.length,
    perDeliveryAgorot: Math.round(closest.perDelivery),
    minOrderAgorot: closest.minOrderAgorot,
    missingAgorot: Math.ceil(closest.missing),
    lowestMinAgorot: Math.min(...gaps.map((g) => g.minOrderAgorot)),
    highestMinAgorot: Math.max(...gaps.map((g) => g.minOrderAgorot)),
    deliveriesThatFit: fit >= 1 && fit < deliveries ? fit : null,
  };
}
