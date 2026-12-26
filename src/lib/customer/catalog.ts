import { STORAGE_SEARCH_WORDS, type StorageValue } from "@/lib/product-tags";
import { restrictedProductIds } from "@/lib/buying-account";
import { servingSupplierIds, type CoverageCustomer } from "@/lib/coverage";
import { db } from "@/lib/db";
import {
  exactPackAgorot,
  pricedPerPack,
  minOrderLabel,
  packLabel,
  packPriceLabel,
  type PackInfo,
  type PackPriceRow,
} from "@/lib/pack";
import type { CatalogItem } from "@/app/customer/baskets/basket-builder";
import { commonCartonSize } from "@/lib/customer/quantity-unit";
import { sameBrand } from "@/lib/engine";

/** המותגים השונים שספקים מוכרים לכל מוצר (בלי כפילויות של רווחים או גרשיים) */
export async function productBrands(
  productIds?: string[],
): Promise<Map<string, string[]>> {
  const offers = await db.supplierOffer.findMany({
    where: {
      available: true,
      brand: { not: null },
      supplier: { status: "APPROVED" },
      ...(productIds ? { productId: { in: productIds } } : {}),
    },
    select: { productId: true, brand: true },
    orderBy: { brand: "asc" },
  });
  const result = new Map<string, string[]>();
  for (const o of offers) {
    const brand = o.brand!.trim();
    if (!brand) continue;
    const list = result.get(o.productId) ?? [];
    if (!list.some((b) => sameBrand(b, brand))) list.push(brand);
    result.set(o.productId, list);
  }
  return result;
}

/** מילים שהחיפוש מוצא לפיהן את המוצר מעבר לשם ולקטגוריה: אחסון ("קפואים") ותגיות ("טבעוני") */
function productSearchTags(p: {
  storage: StorageValue | null;
  tags: string[];
}): string[] {
  return [...(p.storage ? STORAGE_SEARCH_WORDS[p.storage] : []), ...p.tags];
}

/** הקטלוג הקנוני לבחירת מוצרים לסל (בלי מוצרים שממתינים לבדיקה) */
export async function catalogForBasket(): Promise<CatalogItem[]> {
  const products = await db.product.findMany({
    where: { pendingReview: false },
    include: {
      category: { include: { parent: true } },
      // השמות שספקים נותנים למוצר, כדי שלקוח ימצא אותו גם כשהוא מכיר אותו בשם של הספק שלו
      offers: {
        where: { available: true },
        select: {
          supplierProductName: true,
          brand: true,
          packType: true,
          packSize: true,
          packSizeMax: true,
        },
      },
    },
    orderBy: [{ category: { name: "asc" } }, { name: "asc" }],
  });
  const brands = await productBrands();
  return products.map((p) => ({
    brands: brands.get(p.id),
    cartonSize: commonCartonSize(p.offers),
    id: p.id,
    name: p.name,
    unit: p.unit,
    category: p.category.name,
    parentCategory: p.category.parent?.name,
    tags: productSearchTags(p),
    aliases: [
      ...new Set(
        [
          ...p.aliases,
          ...p.offers.flatMap((o) => [o.supplierProductName, o.brand]),
        ].filter((a): a is string => Boolean(a)),
      ),
    ],
  }));
}

/** ספקים מאושרים שמגיעים ללקוח, לבחירת "הספק שלי היום" */
export async function suppliersServing(customer: CoverageCustomer) {
  return db.supplier.findMany({
    where: {
      id: { in: await servingSupplierIds(customer) },
      offers: { some: { available: true } },
    },
    select: {
      id: true,
      companyName: true,
      _count: { select: { offers: { where: { available: true } } } },
      categories: { select: { category: { select: { name: true } } } },
      allCategories: true,
    },
    orderBy: { companyName: "asc" },
  });
}

/** המחירון של ספק אחד במדרגה הראשונה, כנקודת התחלה ל"המחיר שאני משלם היום" */
export async function supplierPriceList(
  supplierId: string,
  customerId?: string,
  now = new Date(),
) {
  const supplier = await db.supplier.findFirst({
    where: { id: supplierId, status: "APPROVED" },
    include: {
      priceTiers: { orderBy: { minMonthlyAgorot: "asc" }, take: 1 },
      offers: {
        where: {
          available: true,
          product: { pendingReview: false },
          // חשבון קנייה של ספק לא רואה מחירי מתחרים על מוצרים שהוא עצמו מוכר
          ...(customerId
            ? {
                productId: {
                  notIn: [...(await restrictedProductIds(customerId))],
                },
              }
            : {}),
        },
        include: {
          product: { include: { category: { include: { parent: true } } } },
          prices: {
            where: {
              status: "LIVE",
              kind: "REGULAR",
              validFrom: { lte: now },
              OR: [{ validTo: null }, { validTo: { gt: now } }],
            },
            orderBy: { validFrom: "desc" },
          },
        },
        orderBy: { product: { name: "asc" } },
      },
    },
  });
  if (!supplier) return null;
  const tierId = supplier.priceTiers[0]?.id;
  const brands = await productBrands(supplier.offers.map((o) => o.productId));
  const items = supplier.offers.map((o) => ({
    product: {
      id: o.product.id,
      name: o.product.name,
      unit: o.product.unit,
      category: o.product.category.name,
      parentCategory: o.product.category.parent?.name,
      tags: productSearchTags(o.product),
      aliases: [o.supplierProductName, o.brand, ...o.product.aliases].filter(
        (a): a is string => Boolean(a),
      ),
      supplierName: o.supplierProductName ?? undefined,
      brands: brands.get(o.product.id),
      cartonSize: commonCartonSize([o]),
      pack: packLabel({ ...o, unit: o.product.unit }),
      minOrder: minOrderLabel({ ...o, unit: o.product.unit }) ?? undefined,
      packPrice: packPriceOf(
        o,
        o.prices.find((p) => p.tierId === tierId),
      ),
    },
    priceAgorot:
      o.prices.find((p) => p.tierId === tierId)?.unitPriceAgorot ?? null,
  }));
  // מוצר שהספק מוכר בכמה אריזות מופיע פעם אחת, עם כל האריזות והמחיר הזול לק״ג
  const byProduct = new Map<string, (typeof items)[number]>();
  for (const item of items) {
    const prev = byProduct.get(item.product.id);
    if (!prev) {
      byProduct.set(item.product.id, item);
      continue;
    }
    const prices = [prev.priceAgorot, item.priceAgorot].filter(
      (p): p is number => p !== null,
    );
    byProduct.set(item.product.id, {
      product: {
        ...prev.product,
        pack: `${prev.product.pack} או ${item.product.pack}`,
        minOrder: undefined,
        packPrice: undefined,
      },
      priceAgorot: prices.length ? Math.min(...prices) : null,
    });
  }
  return {
    id: supplier.id,
    name: supplier.companyName,
    items: [...byProduct.values()],
  };
}

function packPriceOf(
  o: Omit<PackInfo, "unit" | "minQuantity" | "minPacks"> & {
    pricePerPack: boolean;
    product: { unit: PackInfo["unit"] };
  },
  price?: PackPriceRow,
) {
  const pack = { ...o, unit: o.product.unit };
  return price && pricedPerPack(pack)
    ? packPriceLabel(price.unitPriceAgorot, pack, exactPackAgorot(price, o))
    : undefined;
}
