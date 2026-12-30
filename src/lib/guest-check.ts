import { optimizeBasket, volumeScale } from "@/lib/engine/optimize";
import { loadSupplierInputs } from "@/lib/engine/load";
import type { BasketLine } from "@/lib/engine/types";
import { servingSupplierIds } from "@/lib/coverage";
import { geocodeCity } from "@/lib/geocode";
import type { InvoiceLine } from "@/lib/invoices/read";

/** שורה בתוצאה לאורח: המוצר, מה שילם ומה המחיר הזול ביותר שנמצא, בלי שם הספק */
export interface GuestRow {
  productName: string;
  monthlyQuantity: number;
  unit: string;
  paidUnitAgorot: number;
  bestUnitAgorot: number;
  monthlySavingAgorot: number;
}

/** סיכום הבדיקה שמוצג לאורח. שמות הספקים לא נשמרים ולא נשלחים לדפדפן */
export interface GuestSummary {
  /** כמה ספקים באזור מוכרים לפחות מוצר אחד מהחשבונית */
  suppliersInArea: number;
  /** כמה ספקים בשילוב הזול ביותר */
  suppliersInPlan: number;
  /** שורות שהותאמו למוצר בקטלוג ויש להן כמות ומחיר */
  matched: number;
  /** כל שורות המוצרים שנקראו */
  totalLines: number;
  /** העלות החודשית היום, על המוצרים שנמצאו אצל ספקים */
  currentMonthlyAgorot: number;
  /** העלות החודשית בשילוב הזול ביותר, כולל מינימום הזמנה */
  bestMonthlyAgorot: number;
  monthlySavingAgorot: number;
  rows: GuestRow[];
}

const UNIT_SHORT: Record<string, string> = { KG: "ק״ג", LITER: "ליטר", UNIT: "יח׳" };

/**
 * מחשב לאורח כמה היה חוסך: השורות מהחשבונית (מחיר וכמות) מול הספקים שמגיעים לעיר שבחר,
 * עם אותו מנוע של הלקוחות הרשומים (מדרגות, מבצעים ומינימום הזמנה), בהעדפת מחיר.
 */
export async function guestSummary(input: {
  lines: InvoiceLine[];
  catalog: { id: string; name: string; unit: string }[];
  invoicesPerMonth: number;
  discountPct: number;
  city: string;
  regionId: string;
}): Promise<GuestSummary> {
  const byName = new Map(input.catalog.map((c) => [c.name, c]));
  // אותו מוצר בכמה שורות: כמות מצטברת ומחיר ממוצע משוקלל
  const items = new Map<string, { name: string; unit: string; qty: number; paid: number }>();
  for (const l of input.lines) {
    const product = l.productName ? byName.get(l.productName) : undefined;
    if (!product || !(l.quantity && l.quantity > 0) || !(l.unitPriceAgorot && l.unitPriceAgorot > 0)) continue;
    const price = input.discountPct ? l.unitPriceAgorot * (1 - input.discountPct / 100) : l.unitPriceAgorot;
    const e = items.get(product.id) ?? { name: product.name, unit: product.unit, qty: 0, paid: 0 };
    e.qty += l.quantity;
    e.paid += l.quantity * price;
    items.set(product.id, e);
  }
  const lines: BasketLine[] = [...items].map(([productId, e]) => ({
    productId,
    productName: e.name,
    quantity: Math.round(e.qty * input.invoicesPerMonth * 100) / 100,
  }));
  const empty: GuestSummary = {
    suppliersInArea: 0,
    suppliersInPlan: 0,
    matched: lines.length,
    totalLines: input.lines.length,
    currentMonthlyAgorot: 0,
    bestMonthlyAgorot: 0,
    monthlySavingAgorot: 0,
    rows: [],
  };
  if (!lines.length) return empty;

  const point = await geocodeCity(input.city);
  const serving = await servingSupplierIds({
    id: "guest",
    regionId: input.regionId,
    city: input.city,
    lat: point?.lat ?? null,
    lng: point?.lng ?? null,
  });
  const suppliers = await loadSupplierInputs(
    lines.map((l) => l.productId),
    { serving, regionId: input.regionId, kosherRequired: "NONE" },
  );
  const result = optimizeBasket(lines, suppliers, {
    preference: "PRICE",
    deliveriesPerMonth: Math.max(1, Math.round(input.invoicesPerMonth)),
    volumeScale: volumeScale(lines, suppliers, null),
  });
  const plan = result.lowestCost;
  if (!plan) return { ...empty, suppliersInArea: suppliers.length };

  const rows: GuestRow[] = [];
  let current = 0;
  for (const share of plan.suppliers)
    for (const pl of share.lines) {
      const e = items.get(pl.productId);
      if (!e) continue;
      const paidUnit = e.paid / e.qty;
      const paidMonthly = paidUnit * pl.quantity;
      current += paidMonthly;
      rows.push({
        productName: e.name,
        monthlyQuantity: pl.quantity,
        unit: UNIT_SHORT[e.unit] ?? "",
        paidUnitAgorot: Math.round(paidUnit),
        bestUnitAgorot: Math.round(pl.lineTotalAgorot / Math.max(pl.quantity, 1e-9)),
        monthlySavingAgorot: Math.round(paidMonthly - pl.lineTotalAgorot),
      });
    }
  rows.sort((a, b) => b.monthlySavingAgorot - a.monthlySavingAgorot);
  const saving = Math.round(current - plan.totalAgorot);
  return {
    suppliersInArea: suppliers.length,
    suppliersInPlan: plan.suppliers.length,
    matched: lines.length,
    totalLines: input.lines.length,
    currentMonthlyAgorot: Math.round(current),
    bestMonthlyAgorot: plan.totalAgorot,
    monthlySavingAgorot: Math.max(0, saving),
    rows,
  };
}
