import { TrustSignals } from "@/components/trust-signals";
import { responseStats, responseText } from "@/lib/inquiry-deadlines";
import Link from "next/link";
import { db } from "@/lib/db";
import { DealBadge, PriceStatusBadge } from "@/components/price-badge";
import { dealInput } from "@/lib/deal-label";
import { lastValidDay, shortDate } from "@/lib/price-status";
import { requireRole } from "@/lib/auth/current";
import { shekels } from "@/lib/format";
import { pricedPerPack, packLabel, packPriceLabel } from "@/lib/pack";
import {
  listOffers,
  offerImageUrl,
  type OfferWithPrices,
  pricesByTier,
  supplierForUser,
  UNIT_LABEL,
} from "@/lib/supplier/catalog";
import { supplierStats } from "@/lib/supplier/stats";
import { DeleteOfferButton } from "./delete-button";
import { ScrollToSaved } from "./scroll-to-saved";
import { listQuery } from "@/lib/supplier/list-return";
import { OfferImage } from "./offer-image";

type View = "list" | "grid";

function Stat({
  label,
  value,
  note,
  warn,
  link,
}: {
  label: string;
  value: number;
  note: string;
  warn?: boolean;
  link?: boolean;
}) {
  return (
    <div
      className={`rounded-lg border bg-surface p-4 ${warn ? "border-[#e0a800]" : "border-border"} ${link ? "hover:border-accent" : ""}`}
    >
      <p className="text-sm text-muted">{label}</p>
      <p className="text-2xl font-bold">{value}</p>
      <p className="text-xs text-muted">{note}</p>
    </div>
  );
}

function Badges({
  offer,
  pending,
}: {
  offer: OfferWithPrices;
  pending: boolean;
}) {
  return (
    <div className="flex flex-wrap gap-1">
      {!offer.available && (
        <span className="rounded bg-background px-2 py-0.5 text-xs text-muted">
          לא זמין
        </span>
      )}
      {pending && (
        <span className="rounded bg-accent-soft px-2 py-0.5 text-xs">
          מחיר ממתין לאישור
        </span>
      )}
      {offer.product.pendingReview && (
        <span className="rounded bg-background px-2 py-0.5 text-xs text-muted">
          מוצר חדש בבדיקה
        </span>
      )}
    </div>
  );
}

function Actions({ offer, back }: { offer: OfferWithPrices; back: string }) {
  return (
    <div data-needs="prices" className="flex items-center gap-3 text-sm">
      <Link
        href={`/supplier/products/${offer.id}/edit${back ? `?back=${encodeURIComponent(back)}` : ""}`}
        className="text-accent hover:underline"
      >
        עריכה
      </Link>
      <DeleteOfferButton
        offerId={offer.id}
        productName={offer.product.name}
        stay
      />
      <Link href={`/supplier/products/${offer.id}`} className="hover:underline">
        פרטים נוספים
      </Link>
    </div>
  );
}

/** המחיר שהלקוח רואה במדרגה הבסיסית (מבצע אם יש), וסוג המחיר */
function basePrice(offer: OfferWithPrices, firstTierId: string | undefined) {
  const byTier = pricesByTier(offer);
  const entry = firstTierId ? byTier.get(firstTierId) : undefined;
  const pending = [...byTier.values()].some((p) => p.pending !== null);
  const promo =
    entry?.promo != null && entry.live != null && entry.promo < entry.live;
  return {
    live: promo ? entry!.promo : (entry?.live ?? null),
    livePack: promo ? (entry?.promoPack ?? null) : (entry?.livePack ?? null),
    regular: promo ? entry!.live : null,
    pending,
    status:
      entry?.live != null
        ? promo
          ? {
              kind: "PROMOTION",
              updatedAt: entry.promoSince,
              validTo: entry.promoValidTo,
            }
          : {
              kind: "REGULAR",
              updatedAt: entry.liveSince,
              validTo: entry.liveValidTo,
            }
        : null,
    expired: entry?.live == null ? (entry?.expired ?? null) : null,
  };
}

function Deal({ offer }: { offer: OfferWithPrices }) {
  const d = offer.quantityDeal;
  if (!d || (d.validTo && d.validTo <= new Date())) return null;
  return (
    <span className="mt-1 block">
      <DealBadge
        deal={dealInput(d)}
        unitLabel={UNIT_LABEL[offer.product.unit]}
      />
    </span>
  );
}

function PriceType({ price }: { price: ReturnType<typeof basePrice> }) {
  if (price.status) return <PriceStatusBadge {...price.status} />;
  if (price.expired)
    return (
      <span className="text-xs text-danger">
        התוקף פג ב-{shortDate(lastValidDay(price.expired.validTo))}. עדכנו מחיר
        כדי לחזור להשוואות
      </span>
    );
  return null;
}

function ViewToggle({ view, params }: { view: View; params: URLSearchParams }) {
  const link = (v: View) => {
    const next = new URLSearchParams(params);
    next.set("view", v);
    return `/supplier?${next}`;
  };
  const cls = (on: boolean) =>
    `flex items-center gap-1.5 px-3 py-2 text-sm ${on ? "bg-accent-soft font-medium text-accent" : "hover:bg-background"}`;
  return (
    <div
      role="group"
      aria-label="תצוגה"
      className="flex overflow-hidden rounded-md border border-border bg-surface"
    >
      <Link
        href={link("list")}
        aria-current={view === "list"}
        className={cls(view === "list")}
      >
        <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
          <path
            d="M2 3h12M2 8h12M2 13h12"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </svg>
        רשימה
      </Link>
      <Link
        href={link("grid")}
        aria-current={view === "grid"}
        className={cls(view === "grid")}
      >
        <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
          <rect x="2" y="2" width="5" height="5" rx="1" fill="currentColor" />
          <rect x="9" y="2" width="5" height="5" rx="1" fill="currentColor" />
          <rect x="2" y="9" width="5" height="5" rx="1" fill="currentColor" />
          <rect x="9" y="9" width="5" height="5" rx="1" fill="currentColor" />
        </svg>
        קוביות
      </Link>
    </div>
  );
}

export default async function SupplierProducts({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    category?: string;
    view?: string;
    saved?: string;
  }>;
}) {
  const session = await requireRole("SUPPLIER");
  const supplier = await supplierForUser(session.userId);
  const { q = "", category, view: rawView, saved } = await searchParams;
  const view: View = rawView === "grid" ? "grid" : "list";
  const offers = await listOffers(supplier.id, { q, categoryId: category });
  const firstTier = supplier.priceTiers[0];
  const params = new URLSearchParams();
  if (q) params.set("q", q);
  if (category) params.set("category", category);
  const categoryName = category ? offers[0]?.product.category.name : undefined;
  const filtered = Boolean(q || category);
  // לאן לחזור אחרי עריכה: אותו חיפוש ואותה תצוגה
  const back = listQuery({
    q,
    category,
    view: view === "grid" ? "grid" : undefined,
  });
  const stats = filtered ? null : await supplierStats(supplier.id, offers);
  const response = stats
    ? responseText((await responseStats([supplier.id])).get(supplier.id))
    : null;
  const archivedCount = await db.supplierOffer.count({
    where: { supplierId: supplier.id, archivedAt: { not: null } },
  });

  return (
    <div className="flex flex-col gap-4">
      <ScrollToSaved offerId={saved} />
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">{supplier.companyName}</h1>
          <p className="text-sm text-muted">
            {categoryName ? `${categoryName} · ` : ""}
            {offers.length} מוצרים
            {firstTier ? ` · מחירים במדרגת "${firstTier.name}", ללא מע״מ` : ""}
            {archivedCount > 0 && (
              <>
                {" · "}
                <Link
                  href="/supplier/archive"
                  className="text-accent hover:underline"
                >
                  ארכיון ({archivedCount})
                </Link>
              </>
            )}
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap justify-end gap-2">
          <Link
            href="/supplier/products/import"
            data-needs="prices"
            className="rounded-full border border-accent px-4 py-2 text-sm font-medium text-accent hover:bg-accent-soft"
          >
            עדכון מאקסל
          </Link>
          <Link
            href="/supplier/products/new"
            data-needs="prices"
            className="rounded-full bg-accent px-4 py-2 text-sm font-medium text-white"
          >
            + מוצר חדש
          </Link>
        </div>
      </div>

      {stats && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat
            label="הופעות בהשוואות"
            value={stats.views}
            note={`${stats.customers} לקוחות שונים · 30 יום אחרונים`}
          />
          <Link href="/supplier/inquiries" className="contents">
            <Stat
              label="פניות מלקוחות"
              value={stats.leads}
              note={
                response
                  ? `30 יום · ${response}`
                  : "פניות ובקשות השוואה · 30 יום"
              }
              link
            />
          </Link>
          <Stat
            label="מוצרים ללא מחיר"
            value={stats.withoutPrice}
            note={
              stats.pendingPrice
                ? `ועוד ${stats.pendingPrice} עם מחיר שממתין לאישור`
                : "לא מופיעים בהשוואות"
            }
            warn={stats.withoutPrice > 0}
          />
          <Stat
            label="מחירים לעדכון"
            value={stats.stalePrice}
            note="לא עודכנו 30 יום, מוצגים כ״מחירון״"
            warn={stats.stalePrice > 0}
          />
        </div>
      )}
      {stats && (
        <details className="rounded-lg border border-border bg-surface p-3 text-sm">
          <summary className="cursor-pointer font-medium">
            מה לקוחות רואים עליכם (אמינות)
          </summary>
          <p className="mt-1 text-xs text-muted">
            נמדד אוטומטית: תגובה לפניות, תשובות הלקוחות לשאלה &quot;הספק עמד במה
            שהבטיח?&quot; אחרי הזמנה ראשונה, שמירה על מחיר מובטח, ודיווחים
            מאושרים על חיוב יתר.
          </p>
          <TrustSignals supplierId={supplier.id} className="mt-2" />
        </details>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <form role="search" className="flex min-w-0 flex-1 gap-2">
          <input
            type="search"
            name="q"
            defaultValue={q}
            placeholder="חיפוש מוצר"
            aria-label="חיפוש מוצר"
            className="min-w-0 flex-1 rounded-md border border-border bg-surface px-3 py-2 outline-none focus:border-accent"
          />
          {category && <input type="hidden" name="category" value={category} />}
          <input type="hidden" name="view" value={view} />
          <button className="rounded-full border border-border bg-surface px-4 py-2 text-sm">
            חיפוש
          </button>
        </form>
        <ViewToggle view={view} params={params} />
      </div>

      {offers.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border bg-surface p-8 text-center text-sm text-muted">
          {q ? `לא נמצאו מוצרים עבור "${q}".` : "עדיין אין מוצרים ברשימה."}{" "}
          <Link href="/supplier/products/new" className="text-accent">
            הוספת מוצר
          </Link>
        </div>
      ) : view === "list" ? (
        <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface">
          {offers.map((offer) => {
            const price = basePrice(offer, firstTier?.id);
            return (
              <li
                key={offer.id}
                id={`offer-${offer.id}`}
                className="flex scroll-mt-24 flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <OfferImage
                    offerId={offer.id}
                    src={offerImageUrl(offer)}
                    name={offer.product.name}
                    variant="thumb"
                  />
                  <div className="flex min-w-0 flex-col gap-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">{offer.product.name}</span>
                      <Badges offer={offer} pending={price.pending} />
                    </div>
                    <span className="text-sm text-muted">
                      {offer.supplierProductName
                        ? `"${offer.supplierProductName}" · `
                        : ""}
                      {offer.product.category.name} ·{" "}
                      {packLabel({ ...offer, unit: offer.product.unit })}
                      {offer.brand ? ` · ${offer.brand}` : ""}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-6">
                  <span className="whitespace-nowrap text-end">
                    <span className="block font-semibold">
                      {price.live !== null
                        ? `${shekels(price.live, 2)} / ${UNIT_LABEL[offer.product.unit]}`
                        : "אין מחיר"}
                    </span>
                    {price.regular !== null && (
                      <span className="block text-xs text-muted line-through">
                        {shekels(price.regular, 2)}
                      </span>
                    )}
                    {price.live !== null && pricedPerPack(offer) && (
                      <span className="block text-xs text-muted">
                        {packPriceLabel(
                          price.live,
                          { ...offer, unit: offer.product.unit },
                          price.livePack,
                        )}
                      </span>
                    )}
                    <span className="mt-1 block">
                      <PriceType price={price} />
                    </span>
                    <Deal offer={offer} />
                  </span>
                  <Actions offer={offer} back={back} />
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {offers.map((offer) => {
            const price = basePrice(offer, firstTier?.id);
            return (
              <li
                key={offer.id}
                id={`offer-${offer.id}`}
                className="flex scroll-mt-24 flex-col gap-3 rounded-lg border border-border bg-surface p-4"
              >
                <OfferImage
                  offerId={offer.id}
                  src={offerImageUrl(offer)}
                  name={offer.product.name}
                  variant="card"
                />
                <div className="flex flex-col gap-1">
                  <span className="text-xs text-muted">
                    {offer.product.category.name}
                  </span>
                  <span className="font-medium">{offer.product.name}</span>
                  <Badges offer={offer} pending={price.pending} />
                </div>
                <div>
                  <p className="text-xl font-bold">
                    {price.live !== null ? shekels(price.live, 2) : "אין מחיר"}
                    {price.regular !== null && (
                      <span className="ms-2 text-sm font-normal text-muted line-through">
                        {shekels(price.regular, 2)}
                      </span>
                    )}
                  </p>
                  <p className="text-xs text-muted">
                    ל{UNIT_LABEL[offer.product.unit]}
                    {price.live !== null && pricedPerPack(offer)
                      ? ` · ${packPriceLabel(price.live, { ...offer, unit: offer.product.unit }, price.livePack)}`
                      : ` · ${packLabel({ ...offer, unit: offer.product.unit })}`}
                  </p>
                  <div className="mt-1">
                    <PriceType price={price} />
                  </div>
                  <Deal offer={offer} />
                </div>
                <div className="mt-auto border-t border-border pt-3">
                  <Actions offer={offer} back={back} />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
