import { restrictedProductIds } from "@/lib/buying-account";
import { kosherOfferWhere } from "@/lib/kosher";
import { servingSupplierIds } from "@/lib/coverage";
import { db } from "@/lib/db";
import { dealInput, dealLabel } from "@/lib/deal-label";
import type { QuantityDealInput } from "@/lib/engine/quantity-deal";
import { UNIT_LABEL } from "@/lib/format";
import { exactPackAgorot, packLabel, packPriceLabel, type PackPriceRow, pricedPerPack } from "@/lib/pack";
import { supplierNamer } from "./anonymity";

export interface CustomerDeal {
  offerId: string;
  supplierId: string;
  /** השם שהלקוח רואה: "ספק א׳" עד שפנה לספק (ראו anonymity.ts) */
  supplierName: string;
  /** הלקוח כבר מכיר את הספק בשמו */
  supplierKnown: boolean;
  productId: string;
  productName: string;
  unitLabel: string;
  pack: string;
  /** המחיר הרגיל במחירון הבסיסי */
  regularAgorot: number | null;
  regularPackPrice?: string;
  /** מבצע מחיר עד תאריך */
  promotion: { priceAgorot: number; validTo: Date | null; packPrice?: string } | null;
  /** מבצע כמות */
  quantityDeal: (QuantityDealInput & { label: string }) | null;
  /** המוצר נמצא באחד הסלים של הלקוח */
  inMyBaskets: boolean;
}

/**
 * המבצעים שהלקוח יכול לראות: מבצעי מחיר ומבצעי כמות בתוקף, אצל ספקים מאושרים שמספקים לאזור שלו.
 * מוצרים שבסלים של הלקוח מופיעים ראשונים. ספק שהלקוח עוד לא פנה אליו מוצג בלי שם.
 */
export async function customerDeals(customerId: string, now = new Date()): Promise<CustomerDeal[]> {
  const customer = await db.customer.findUniqueOrThrow({
    where: { id: customerId },
    select: {
      id: true,
      regionId: true,
      city: true,
      lat: true,
      lng: true,
      kosherRequired: true,
      baskets: { select: { items: { select: { productId: true } } } },
    },
  });
  const mine = new Set(customer.baskets.flatMap((b) => b.items.map((i) => i.productId)));
  const [serving, namer] = await Promise.all([servingSupplierIds(customer), supplierNamer(customerId)]);
  const valid = { validFrom: { lte: now }, OR: [{ validTo: null }, { validTo: { gt: now } }] };
  const offers = await db.supplierOffer.findMany({
    where: {
      available: true,
      product: { pendingReview: false },
      productId: { notIn: [...(await restrictedProductIds(customerId))] },
      supplierId: { in: serving },
      ...kosherOfferWhere(customer.kosherRequired),
      OR: [
        { quantityDeal: { OR: [{ validTo: null }, { validTo: { gt: now } }] } },
        { prices: { some: { status: "LIVE", kind: "PROMOTION", ...valid } } },
      ],
    },
    include: {
      product: true,
      quantityDeal: true,
      supplier: {
        select: {
          id: true,
          companyName: true,
          priceTiers: { orderBy: { minMonthlyAgorot: "asc" }, take: 1, select: { id: true } },
        },
      },
      prices: { where: { status: "LIVE", ...valid }, orderBy: { validFrom: "desc" } },
    },
  });

  const deals: CustomerDeal[] = [];
  for (const o of offers) {
    const base = o.supplier.priceTiers[0]?.id;
    const tierPrices = o.prices.filter((p) => p.tierId === base);
    const regular = tierPrices.find((p) => p.kind === "REGULAR") ?? null;
    const promo = tierPrices.find((p) => p.kind === "PROMOTION") ?? null;
    const pack = { ...o, unit: o.product.unit };
    const unitLabel = UNIT_LABEL[o.product.unit];
    const packPrice = (row: PackPriceRow) =>
      pricedPerPack(o) ? packPriceLabel(row.unitPriceAgorot, pack, exactPackAgorot(row, o)) : undefined;
    const promotion =
      promo && (!regular || promo.unitPriceAgorot < regular.unitPriceAgorot)
        ? { priceAgorot: promo.unitPriceAgorot, validTo: promo.validTo, packPrice: packPrice(promo) }
        : null;
    const deal = o.quantityDeal && (!o.quantityDeal.validTo || o.quantityDeal.validTo > now) ? o.quantityDeal : null;
    if (!promotion && !deal) continue;
    deals.push({
      offerId: o.id,
      supplierId: o.supplier.id,
      supplierName: namer.name(o.supplier.id, o.supplier.companyName),
      supplierKnown: namer.known(o.supplier.id),
      productId: o.productId,
      productName: o.product.name,
      unitLabel,
      pack: packLabel(pack),
      regularAgorot: regular?.unitPriceAgorot ?? null,
      regularPackPrice: regular ? packPrice(regular) : undefined,
      promotion,
      quantityDeal: deal ? { ...dealInput(deal), label: dealLabel(dealInput(deal), unitLabel) } : null,
      inMyBaskets: mine.has(o.productId),
    });
  }
  return deals.sort(
    (a, b) => Number(b.inMyBaskets) - Number(a.inMyBaskets) || a.productName.localeCompare(b.productName, "he"),
  );
}

/** פנייה בעקבות מבצע, כפי שנשמרת עם הפנייה ומוצגת לספק */
export interface DealInquirySnapshot {
  productName: string;
  unitLabel: string;
  pack: string;
  /** תיאור המבצע, למשל "מבצע כמות: מ-100 ליטר בהזמנה, ₪9.90 לליטר" */
  dealText: string;
  regularAgorot: number | null;
  /** הכמות שהלקוח רוצה בכל הזמנה, ביחידות בסיס */
  quantityPerOrder: number | null;
  deliveriesPerMonth: number | null;
  /** ההצעה של הספק שהמבצע עליה, לפנייה חדשה על אותו מבצע (חסר בפניות ישנות) */
  offerId?: string;
}

export function isDealSnapshot(value: unknown): value is DealInquirySnapshot {
  return typeof value === "object" && value !== null && typeof (value as DealInquirySnapshot).dealText === "string";
}
