import { requirePermission } from "@/lib/auth/permission-check";
import { requireRole } from "@/lib/auth/current";
import { db } from "@/lib/db";
import { categoryTree, selectableCategories } from "@/lib/categories";
import { domainCategoryIds, supplierForUser } from "@/lib/supplier/catalog";
import { ProductForm } from "../product-form";
import { effectiveKosher, kosherText } from "@/lib/kosher";
import type { CategoryPlace, MarketProduct } from "@/lib/product-tags";

export default async function NewProductPage({
  searchParams,
}: {
  searchParams: Promise<{ addPack?: string; product?: string }>;
}) {
  const session = await requireRole("SUPPLIER");
  await requirePermission("prices", session.userId);
  const supplier = await supplierForUser(session.userId);
  // אריזה נוספת למוצר שכבר ברשימה: מתחילים מפרטי המוצר, בלי אריזה ומחירים
  const { addPack, product } = await searchParams;
  // הגיעו מדף הביקוש באזור: המוצר כבר נבחר
  const wanted =
    !addPack && product
      ? await db.product.findFirst({
          where: { id: product, pendingReview: false },
          select: { name: true, categoryId: true, unit: true },
        })
      : null;
  const base = addPack
    ? await db.supplierOffer.findFirst({
        where: { id: addPack, supplierId: supplier.id },
        include: { product: { select: { name: true, categoryId: true, unit: true } } },
      })
    : null;
  // ספק רואה רק את סוגי המוצרים והמוצרים מהתחומים שבחר
  const domains = await domainCategoryIds(supplier);
  const [tree, catalog, all] = await Promise.all([
    categoryTree(),
    db.product.findMany({
      where: {
        pendingReview: false,
        offers: { none: { supplierId: supplier.id, archivedAt: null } },
        ...(domains ? { categoryId: { in: domains } } : {}),
      },
      orderBy: { name: "asc" },
      select: { name: true, categoryId: true, unit: true },
    }),
    // כל המוצרים של כל הספקים: לאיזו קטגוריה ספקים אחרים שייכו מוצרים קפואים דומים
    db.product.findMany({
      where: { pendingReview: false },
      select: {
        name: true,
        categoryId: true,
        storage: true,
        offers: {
          where: { archivedAt: null, supplierId: { not: supplier.id } },
          select: { supplierId: true },
        },
      },
    }),
  ]);
  const categories = selectableCategories(tree, domains);
  // מספור ספקים פנימי, כדי לא לשלוח לדפדפן מזהים של ספקים אחרים
  const supplierNo = new Map<string, number>();
  const market: MarketProduct[] = all.map((p) => ({
    name: p.name,
    categoryId: p.categoryId,
    storage: p.storage,
    suppliers: [
      ...new Set(
        p.offers.map((o) => {
          if (!supplierNo.has(o.supplierId))
            supplierNo.set(o.supplierId, supplierNo.size);
          return supplierNo.get(o.supplierId)!;
        }),
      ),
    ],
  }));
  const places: CategoryPlace[] = tree.flatMap((d) =>
    d.children.length
      ? d.children.map((c) => ({ ...c, department: d.name }))
      : [{ id: d.id, name: d.name, department: d.name }],
  );
  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-2xl font-bold">{base ? `אריזה נוספת: ${base.product.name}` : "מוצר חדש"}</h1>
        {base && (
          <p className="text-sm text-muted">
            מוסיפים את אותו מוצר בגודל אריזה אחר, עם מחיר משלו. הלקוח יראה בהשוואה את האריזה שמשתלמת לכמות שלו, ואת
            האחרות מתחתיה.
          </p>
        )}
      </div>
      <div className="rounded-lg border border-border bg-surface p-5">
        <ProductForm
          kosherDefault={kosherText(effectiveKosher({ kosher: null }, supplier))}
          initial={{
            addPack: Boolean(base),
            productName: base?.product.name ?? wanted?.name ?? "",
            categoryId: base?.product.categoryId ?? wanted?.categoryId ?? "",
            unit: base?.product.unit ?? wanted?.unit ?? "KG",
            brand: base?.brand ?? "",
            supplierSku: "",
            supplierProductName: base?.supplierProductName ?? "",
            packType: "",
            packSize: 1,
            packSizeMax: null,
            minQuantity: 0,
            minPacks: null,
            pricePerPack: false,
            available: true,
            prices: {},
            imageSrc: null,
          }}
          categories={categories}
          catalog={catalog}
          market={market}
          places={places}
          tiers={supplier.priceTiers}
          imageSuggestions={!supplier.isManufacturer}
        />
      </div>
    </div>
  );
}
