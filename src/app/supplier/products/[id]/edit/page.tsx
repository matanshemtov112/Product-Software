import Link from "next/link";
import { requirePermission } from "@/lib/auth/permission-check";
import { lockedInquiriesWith } from "@/lib/inquiry-deadlines";
import { dateTime } from "@/lib/quote-validity";
import { db } from "@/lib/db";
import { priceVersion } from "@/lib/supplier/prices";
import { nominalPackSize } from "@/lib/pack";
import { notFound, redirect } from "next/navigation";
import { requireRole } from "@/lib/auth/current";
import { categoryTree, selectableCategories } from "@/lib/categories";
import { getOffer, offerImageUrl, pricesByTier, supplierForUser } from "@/lib/supplier/catalog";
import { validUntilInput } from "@/lib/supplier/pricing-rules";
import { ProductForm } from "../../product-form";
import { effectiveKosher, kosherText } from "@/lib/kosher";
import { activeGuaranteesFor } from "@/lib/guarantees";
import { dayText } from "@/lib/guarantee-view";

export default async function EditProductPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ back?: string; deal?: string }>;
}) {
  const { id } = await params;
  const { back, deal } = await searchParams;
  const session = await requireRole("SUPPLIER");
  await requirePermission("prices", session.userId);
  const supplier = await supplierForUser(session.userId);
  const offer = await getOffer(supplier.id, id);
  if (!offer) notFound();
  // מוצר בארכיון לא נערך; מחזירים אותו מהארכיון קודם
  if (offer.archivedAt) redirect(`/supplier/products/${offer.id}`);
  const [categories, locked, guaranteed] = await Promise.all([
    categoryTree().then((t) => selectableCategories(t, null)),
    lockedInquiriesWith(supplier.id, offer.product.name),
    activeGuaranteesFor(supplier.id, offer.productId),
  ]);
  const byTier = pricesByTier(offer);
  // ספק שמזין מחיר לאריזה רואה את המחיר לאריזה, כפי שהזין
  // מחיר לאריזה מוצג כפי שהוזן (exactPack); אחרת מחושב מהמחיר ליחידה
  const shown = (agorot: number | null | undefined, exactPack?: number | null) =>
    agorot
      ? ((offer.pricePerPack ? (exactPack ?? Math.round(agorot * nominalPackSize(offer))) : agorot) / 100).toFixed(2)
      : "";
  const prices = Object.fromEntries(
    supplier.priceTiers.map((t) => {
      const p = byTier.get(t.id);
      return [t.id, p?.live != null ? shown(p.live, p.livePack) : shown(p?.expired?.price, p?.expired?.pack)];
    }),
  );
  const promoPrices = Object.fromEntries(
    supplier.priceTiers.map((t) => [t.id, shown(byTier.get(t.id)?.promo, byTier.get(t.id)?.promoPack)]),
  );
  const base = supplier.priceTiers[0] ? byTier.get(supplier.priceTiers[0].id) : undefined;
  const promoTier = [...byTier.values()].find((p) => p.promoValidTo);
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-bold">עריכת {offer.product.name}</h1>
      {locked.count > 0 && locked.until && (
        <p role="note" className="rounded-md border border-[#e0b400] bg-[#fff8db] px-4 py-3 text-sm text-black">
          {locked.count === 1 ? "יש פנייה פתוחה אחת" : `יש ${locked.count} פניות פתוחות`} עם המוצר הזה. המחיר שהלקוחות
          קיבלו בהן נעול עד {dateTime(locked.until)}, ושינוי המחיר כאן לא יחול עליהן. הוא יחול על השוואות חדשות.
        </p>
      )}
      {guaranteed.customers > 0 && guaranteed.until && (
        <p role="note" className="rounded-md border border-good bg-good-soft px-4 py-3 text-sm">
          {guaranteed.customers === 1 ? "ללקוח אחד" : `ל-${guaranteed.customers} לקוחות`} יש מחיר מובטח על המוצר הזה, עד{" "}
          {dayText(guaranteed.until)}. שינוי המחיר כאן לא משנה את המחיר שהבטחתם להם.{" "}
          <Link href="/supplier/agreements" className="text-accent-text underline">
            לעסקאות
          </Link>
        </p>
      )}
      <div className="rounded-lg border border-border bg-surface p-5">
        <ProductForm
          kosherDefault={kosherText(effectiveKosher({ kosher: null }, supplier))}
          back={back}
          imageSuggestions={!supplier.isManufacturer}
          openDeal={deal === "1"}
          initial={{
            offerId: offer.id,
            productName: offer.product.name,
            categoryId: offer.product.categoryId,
            unit: offer.product.unit,
            brand: offer.brand ?? "",
            pendingBrand: offer.pendingBrand,
            priceVersion: await priceVersion(db, offer.id),
            barcode: offer.barcode ?? "",
            kosher: offer.kosher ?? "",
            kosherAuthority: offer.kosherAuthority ?? "",
            supplierSku: offer.supplierSku ?? "",
            supplierProductName: offer.supplierProductName ?? "",
            packType: offer.packType ?? "",
            packSize: offer.packSize,
            packSizeMax: offer.packSizeMax,
            minQuantity: offer.minQuantity,
            minPacks: offer.minPacks,
            pricePerPack: offer.pricePerPack,
            available: offer.available,
            prices,
            imageSrc: offerImageUrl(offer),
            imageCredit: offer.image?.credit ?? null,
            priceType: base?.liveValidTo || base?.expired ? "UNTIL" : "FIXED",
            validUntil: validUntilInput(base?.liveValidTo),
            promoPrices,
            promoUntil: validUntilInput(promoTier?.promoValidTo),
            deal: offer.quantityDeal
              ? {
                  min: String(offer.quantityDeal.minPacks ?? offer.quantityDeal.minPerOrder),
                  minIn: offer.quantityDeal.minPacks ? "packs" : "units",
                  type: offer.quantityDeal.priceAgorot != null ? "price" : "pct",
                  value:
                    offer.quantityDeal.priceAgorot != null
                      ? shown(offer.quantityDeal.priceAgorot)
                      : String(offer.quantityDeal.discountPct ?? ""),
                  until: validUntilInput(offer.quantityDeal.validTo),
                }
              : null,
          }}
          categories={categories}
          catalog={[]}
          tiers={supplier.priceTiers}
        />
      </div>
    </div>
  );
}
