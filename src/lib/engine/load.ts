import { legacyReviewsEnabled } from "@/lib/ratings/flags";
import { restrictedProductIds } from "@/lib/buying-account";
import { servingSupplierIds } from "@/lib/coverage";
import { db } from "@/lib/db";
import { supplierNamer } from "@/lib/customer/anonymity";
import { kosherOfferWhere } from "@/lib/kosher";
import {
  exactPackAgorot,
  minBaseQuantity,
  minOrderLabel,
  nominalPackSize,
  packLabel,
} from "@/lib/pack";
import { volumeScale } from "./optimize";
import { offerChangeNote } from "@/lib/supplier/offer-changes";
import type { BasketLine, SupplierInput } from "./types";

/**
 * הספקים שמגיעים ללקוח (או לאורח, לפי עיר ואזור) עם המחיר העדכני של כל מוצר מהרשימה, בפורמט של המנוע.
 * משמש גם את הבדיקה של אורח בלי חשבון (src/lib/guest-check.ts)
 */
export async function loadSupplierInputs(
  productIds: string[],
  where: {
    serving: string[];
    regionId: string;
    kosherRequired: Parameters<typeof kosherOfferWhere>[0];
  },
  now = new Date(),
): Promise<SupplierInput[]> {
  const serving = where.serving;
  const kosher = kosherOfferWhere(where.kosherRequired);
  const suppliers = await db.supplier.findMany({
    where: {
      id: { in: serving },
      offers: {
        some: { productId: { in: productIds }, available: true, ...kosher },
      },
    },
    include: {
      deliveryZones: { where: { regionId: where.regionId } },
      priceTiers: true,
      offers: {
        where: { productId: { in: productIds }, available: true, ...kosher },
        include: {
          product: { select: { unit: true } },
          quantityDeal: true,
          replaces: { select: { brand: true, archivedAt: true } },
          prices: {
            where: {
              status: "LIVE",
              validFrom: { lte: now },
              OR: [{ validTo: null }, { validTo: { gt: now } }],
            },
            orderBy: [{ validFrom: "desc" }, { createdAt: "desc" }],
          },
        },
      },
      // הביקורות הישנות (8 ציונים) כבויות: בלי LEGACY_REVIEWS=1 הן לא נטענות ולא משפיעות על הדירוג
      reviews: {
        where: { status: "PUBLISHED" },
        select: { overall: true },
        ...(legacyReviewsEnabled() ? {} : { take: 0 }),
      },
    },
  });

  // תשובות "הספק עמד במה שהבטיח?" בשנה האחרונה
  const answers = await db.orderFeedback.groupBy({
    by: ["supplierId", "answer"],
    where: {
      // תשובות שמנהל הסתיר או מחק לא נספרות
      hiddenAt: null,
      deletedAt: null,
      supplierId: { in: suppliers.map((s) => s.id) },
      createdAt: { gte: new Date(now.getTime() - 365 * 86_400_000) },
    },
    _count: true,
  });
  const promisesOf = (id: string) => {
    const mine = answers.filter((a) => a.supplierId === id);
    if (!mine.length) return undefined;
    const count = (k: "YES" | "PARTIAL" | "NO") =>
      mine.find((a) => a.answer === k)?._count ?? 0;
    return { yes: count("YES"), partial: count("PARTIAL"), no: count("NO") };
  };

  return suppliers.map((s) => {
    const zone = s.deliveryZones[0];
    const rating =
      s.reviews.length >= MIN_REVIEWS_FOR_RATING
        ? s.reviews.reduce((sum, r) => sum + r.overall, 0) / s.reviews.length
        : null;
    return {
      id: s.id,
      name: s.companyName,
      minOrderAgorot: s.minOrderAgorot,
      rating,
      reliability: s.reliability,
      promises: promisesOf(s.id),
      // ספק שמגיע לפי אזור על המפה אולי בלי אזור כללי; המשלוח חינם בכל מקרה
      delivery: {
        feeAgorot: zone?.feeAgorot ?? 0,
        freeAboveAgorot: zone?.freeAboveAgorot ?? null,
      },
      tiers: s.priceTiers.map((t) => ({
        id: t.id,
        name: t.name,
        minMonthlyAgorot: t.minMonthlyAgorot,
      })),
      offers: s.offers.map((o) => {
        const prices: SupplierInput["offers"][number]["prices"] = {};
        // מבצע בתוקף גובר על מחיר רגיל אם הוא זול יותר; אחרת המחיר העדכני ביותר
        for (const p of o.prices.filter((x) => x.kind === "REGULAR")) {
          const exact = exactPackAgorot(p, o);
          prices[p.tierId] ??= {
            unitPriceAgorot: p.unitPriceAgorot,
            ...(exact != null ? { packAgorot: exact } : {}),
            kind: "REGULAR",
            updatedAt: p.validFrom.toISOString(),
            validTo: p.validTo?.toISOString(),
          };
        }
        for (const p of o.prices.filter((x) => x.kind === "PROMOTION")) {
          const current = prices[p.tierId];
          if (!current || p.unitPriceAgorot < current.unitPriceAgorot) {
            const exact = exactPackAgorot(p, o);
            prices[p.tierId] = {
              unitPriceAgorot: p.unitPriceAgorot,
              ...(exact != null ? { packAgorot: exact } : {}),
              kind: "PROMOTION",
              updatedAt: p.validFrom.toISOString(),
              validTo: p.validTo?.toISOString(),
              ...(current ? { regularAgorot: current.unitPriceAgorot } : {}),
            };
          }
        }
        const pack = { ...o, unit: o.product.unit };
        // אריזה שהשתנתה לאחרונה או מוצר חלופי: מסמנים ללקוח ליד המחיר
        const changeNote = offerChangeNote(o, packLabel(pack), now);
        return {
          offerId: o.id,
          productId: o.productId,
          packSize: nominalPackSize(o),
          ...(o.brand ? { brand: o.brand } : {}),
          ...(changeNote ? { changeNote } : {}),
          minQuantity: minBaseQuantity(pack),
          packLabel: packLabel(pack),
          minOrderLabel: minOrderLabel(pack),
          packInfo: {
            unit: pack.unit,
            packType: o.packType,
            packSize: o.packSize,
            packSizeMax: o.packSizeMax,
            pricePerPack: o.pricePerPack,
          },
          prices,
          quantityDeal:
            o.quantityDeal &&
            (!o.quantityDeal.validTo || o.quantityDeal.validTo > now)
              ? {
                  minPerOrder: o.quantityDeal.minPerOrder,
                  minPacks: o.quantityDeal.minPacks,
                  discountPct: o.quantityDeal.discountPct,
                  priceAgorot: o.quantityDeal.priceAgorot,
                  validTo: o.quantityDeal.validTo?.toISOString() ?? null,
                }
              : undefined,
        };
      }),
    };
  });
}

/** מספר הביקורות המינימלי שממנו משתמשים בדירוג האמיתי של ספק */
export const MIN_REVIEWS_FOR_RATING = 5;

/**
 * טוען את הקלט למנוע עבור סל: הפריטים, והספקים המאושרים שמספקים לאזור של הלקוח,
 * עם המחיר העדכני לכל מדרגה. מחירים שממתינים לאישור או שתוקפם פג לא נכללים.
 */
export async function loadEngineInput(basketId: string, now = new Date()) {
  const basket = await db.basket.findUniqueOrThrow({
    where: { id: basketId },
    include: {
      customer: true,
      items: { include: { product: { include: { category: true } } } },
    },
  });
  // חשבון קנייה של ספק: בלי מחירי מתחרים על מוצרים שהספק עצמו מוכר (המוצר יופיע כלא זמין)
  const restricted = await restrictedProductIds(basket.customerId);
  const productIds = basket.items
    .map((i) => i.productId)
    .filter((id) => !restricted.has(id));
  const serving = await servingSupplierIds(basket.customer);

  const loaded = await loadSupplierInputs(
    productIds,
    {
      serving,
      regionId: basket.customer.regionId,
      kosherRequired: basket.customer.kosherRequired,
    },
    now,
  );
  // השוואה בלי שמות: ספק שהעסק עוד לא פנה אליו מוצג כ"ספק א׳"
  const namer = await supplierNamer(basket.customerId);
  const supplierInputs = loaded.map((s) => ({ ...s, name: namer.name(s.id, s.name) }));

  const lines: BasketLine[] = basket.items.map((i) => ({
    productId: i.productId,
    productName: i.product.name,
    quantity: i.monthlyQuantity,
    excludedSupplierIds: i.excludedSupplierIds,
    ...(i.preferredBrand ? { brand: i.preferredBrand } : {}),
  }));

  const currentCostAgorot = basket.items.every(
    (i) => i.currentUnitPriceAgorot !== null,
  )
    ? Math.round(
        basket.items.reduce(
          (sum, i) => sum + i.monthlyQuantity * (i.currentUnitPriceAgorot ?? 0),
          0,
        ),
      )
    : null;

  return {
    basket,
    lines,
    suppliers: supplierInputs,
    options: {
      preference: basket.customer.preference,
      deliveriesPerMonth: basket.deliveriesPerMonth,
      // לפי הגבול התחתון של הטווח, כדי לא להבטיח מחירים שהלקוח לא בטוח זכאי להם
      volumeScale: volumeScale(
        lines,
        supplierInputs,
        basket.monthlyVolumeMinAgorot,
      ),
      currentCostAgorot,
    },
  };
}
