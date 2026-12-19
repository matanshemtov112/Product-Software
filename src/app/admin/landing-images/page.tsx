/* eslint-disable @next/next/no-img-element -- תמונות מוצר מה-API שלנו, בגדלים שונים */
import { requireAdmin } from "@/lib/auth/admin";
import { db } from "@/lib/db";
import { categoryTone, toneStyle } from "@/lib/category-tone";

export const metadata = { title: "תמונות למסך הכניסה · ניהול" };

/**
 * תמונות מוצר שספקים אישרו להציג בפס המוצרים במסך הכניסה. מכאן בוחרים תמונות חדשות לפס
 * (הרשימה עצמה מנוהלת בקוד, ב-src/components/landing/product-marquee.tsx). ספק שביטל את האישור יוצא מהרשימה.
 */
export default async function LandingImages() {
  await requireAdmin();
  const images = await db.offerImage.findMany({
    where: { landingConsent: true, offer: { archivedAt: null } },
    orderBy: { landingConsentAt: "desc" },
    select: {
      offerId: true,
      updatedAt: true,
      landingConsentAt: true,
      offer: {
        select: {
          supplierProductName: true,
          product: { select: { name: true, storage: true, category: { select: { name: true, parent: { select: { name: true } } } } } },
          supplier: { select: { companyName: true } },
        },
      },
    },
  });
  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-2xl font-bold">תמונות למסך הכניסה</h1>
        <p className="max-w-3xl text-sm text-muted">
          תמונות שספקים העלו ואישרו להציג בפס המוצרים במסך הכניסה של האתר. ספק נשאל על כל תמונה חדשה שהוא מעלה, ויכול
          לבטל את האישור בעמוד המוצר; אז התמונה יוצאת מהרשימה כאן ומהפס.
        </p>
      </div>
      {images.length === 0 ? (
        <p className="rounded-lg border border-border bg-surface p-5 text-sm text-muted">עדיין אין תמונות מאושרות.</p>
      ) : (
        <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {images.map((i) => {
            const src = `/api/offer-images/${i.offerId}?v=${i.updatedAt.getTime()}`;
            return (
              <li key={i.offerId} className="flex flex-col gap-2 rounded-lg border border-border bg-surface p-3">
                <a href={src} target="_blank" rel="noopener" className="product-tile block aspect-square rounded-md" style={toneStyle(categoryTone(i.offer.product.category, i.offer.product.storage))}>
                  <img src={src} alt={i.offer.product.name} className="size-full object-contain p-3" />
                </a>
                <p className="text-sm font-medium">{i.offer.supplierProductName ?? i.offer.product.name}</p>
                <p className="text-xs text-muted">
                  {i.offer.supplier.companyName}
                  {i.landingConsentAt && ` · אושר ${i.landingConsentAt.toLocaleDateString("he-IL")}`}
                </p>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
