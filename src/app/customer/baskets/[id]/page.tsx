import { responseStats, responseText } from "@/lib/inquiry-deadlines";
import Link from "next/link";
import { VerifiedBadge } from "@/components/verified-badge";
import { notFound } from "next/navigation";
import { after } from "next/server";
import { BlockedList, CostBreakdown } from "@/components/effective-cost";
import { Card } from "@/components/form";
import { PlanCard } from "@/components/plan-card";
import { OfferFacts } from "@/components/offer-facts";
import { SplitAdviceCard } from "@/components/split-advice";
import { splitAdvice } from "@/lib/customer/split-advice";
import { LOCK_DAYS } from "@/lib/quote-validity";
import { BrandChoices } from "@/components/brand-choices";
import { ProductComparison } from "@/components/product-comparison";
import { SendToSupplierLink } from "@/components/send-to-supplier";
import { requireRole } from "@/lib/auth/current";
import { checkSnapshot, compareChecks, isCheckSnapshot } from "@/lib/customer/checks";
import { rankSuppliers, suppliersToShow } from "@/lib/customer/fit";
import { minimumGap } from "@/lib/customer/minimum-gap";
import { volumeRangeFor } from "@/lib/customer/volume";
import { recordSupplierViews } from "@/lib/supplier/stats";
import { recordDemand } from "@/lib/supplier/demand";
import { RESTRICTED_NOTE, restrictedProductIds } from "@/lib/buying-account";
import { analyzeBasket, customerForUser, getBasket, paidComparison } from "@/lib/customer/quotes";
import { ANONYMOUS_NOTE, supplierNamer } from "@/lib/customer/anonymity";
import { shekels, UNIT_LABEL } from "@/lib/format";
import { deleteBasket, recordCheck } from "../../actions";
import { DeleteBasketButton } from "./delete-button";
import { SendInquiryDialog, type DialogSupplier } from "./send-inquiry-dialog";
import {
  basketInquirySuppliers,
  basketLimitReached,
  BASKET_LIMIT_MESSAGE,
  customerProfile,
  inquiryVerification,
} from "@/lib/customer/profile";
import { CONSENT_TEXT, leadGate } from "@/lib/leads";
import { OPEN_INQUIRY } from "@/lib/inquiries";
import { seenQuote } from "@/lib/quote-changes";
import { ConfirmForm } from "@/components/confirm-form";
import { db } from "@/lib/db";
import { retentionEnd } from "@/lib/invoices/retention";
import { deleteInvoice } from "../../history/actions";

const SOURCE_LABEL = {
  MANUAL: "רשימה שבניתם",
  TEMPLATE: "רשימה סטנדרטית",
  INVOICE: "מחשבונית",
  CURRENT_SUPPLIER: "לפי הספק הנוכחי",
} as const;

const PREFERENCE_LABEL = {
  PRICE: "מחיר קודם",
  BALANCED: "מאוזן",
  SERVICE: "שירות קודם",
} as const;

const date = (d: Date) => d.toLocaleDateString("he-IL");

/** סכום שינוי עם סימן וצבע: ירידה בירוק, עלייה באדום */
/** מספר העמודות לפי מספר הספקים שמוצגים זה לצד זה */
const SUPPLIER_COLUMNS: Record<number, string> = {
  0: "",
  1: "",
  2: "md:grid-cols-2",
  3: "md:grid-cols-3",
  4: "md:grid-cols-2 xl:grid-cols-4",
  5: "md:grid-cols-3 xl:grid-cols-5",
};

function Delta({ agorot }: { agorot: number }) {
  if (agorot === 0) return <span className="text-muted">ללא שינוי</span>;
  return (
    <span className={agorot < 0 ? "font-medium text-good" : "font-medium text-danger"}>
      {agorot < 0 ? `ירד ב-${shekels(-agorot)}` : `עלה ב-${shekels(agorot)}`}
    </span>
  );
}

export default async function BasketPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ checked?: string }>;
}) {
  const { id } = await params;
  const { checked } = await searchParams;
  const session = await requireRole("CUSTOMER");
  const customer = await customerForUser(session.userId);
  // הסל והניתוח נטענים במקביל; ניתוח של סל שאינו של הלקוח (או שלא קיים) לא מוצג לעולם
  const [basket, analysis, invoice, namer] = await Promise.all([
    getBasket(customer.id, id),
    analyzeBasket(id).catch(() => null),
    db.invoice.findFirst({
      where: { basketId: id, customerId: customer.id },
      select: { id: true, createdAt: true },
    }),
    supplierNamer(customer.id),
  ]);
  if (!basket || !analysis) notFound();
  const restricted = await restrictedProductIds(customer.id);
  const ownProducts = basket.items.filter((i) => restricted.has(i.productId)).map((i) => i.product.name);
  // סטטיסטיקת צפיות לספקים נרשמת אחרי שהדף נשלח, כדי לא לעכב את הלקוח
  after(async () => {
    await recordSupplierViews(
      basket.id,
      customer.id,
      analysis.rows.map((r) => r.supplierId),
    );
    // אות ביקוש מצטבר לספקים באזור (בלי פרטי העסק, הכמויות או החשבונית)
    await recordDemand(
      customer.id,
      basket.items.map((i) => i.productId),
      basket.source === "INVOICE" ? "INVOICE" : "PRICE_CHECK",
      Boolean(basket.currentSupplierId || basket.currentSupplierName),
    );
  });
  const { result, rows } = analysis;

  const lastRun = basket.runs[0];
  // ספק שהלקוח חסם מאז הבדיקה לא מופיע ב"מה השתנה"
  const blocked = new Set(
    (
      await db.supplierBlock.findMany({
        where: { customerId: customer.id, mode: "BLOCK" },
        select: { supplierId: true },
      })
    ).map((b) => b.supplierId),
  );
  const compared =
    lastRun && isCheckSnapshot(lastRun.result) && !checked
      ? compareChecks(lastRun.result, checkSnapshot(analysis))
      : null;
  // בבדיקות ישנות נשמר השם האמיתי: מעבירים אותו שוב דרך השמות, כדי שספק שלא פניתם אליו יישאר "ספק א׳"
  const comparison = compared && {
    ...compared,
    changes: compared.changes
      .filter((c) => !blocked.has(c.supplierId))
      .map((c) => ({ ...c, name: namer.name(c.supplierId, c.name) })),
  };
  const current = basket.currentSupplierId ? rows.find((r) => r.supplierId === basket.currentSupplierId) : undefined;
  const responses = await responseStats(rows.map((r) => r.supplierId));
  const ranked = rankSuppliers(
    rows.map((r) => ({
      response: responses.has(r.supplierId)
        ? {
            ...responses.get(r.supplierId)!,
            text: responseText(responses.get(r.supplierId)),
          }
        : undefined,
      supplierId: r.supplierId,
      supplierName: r.supplierName,
      supplier: r.supplier,
      covered: r.snapshot.lines.length,
      categories: r.categories,
      totalAgorot: r.quote.share.totalAgorot,
      deliveryAgorot: r.quote.share.deliveryAgorot,
      bestAlternativeAgorot: r.quote.bestAlternativeAgorot,
      gapAgorot: r.quote.gapAgorot,
      tierName: r.quote.share.tierName,
      tierRange: r.quote.share.tierRange,
      nextTier: r.quote.share.nextTier,
    })),
    analysis.lineCount,
    customer.preference,
  );
  const volume = volumeRangeFor(basket.monthlyVolumeMinAgorot);
  // כשאין ספק אחד לכל הסל: מה חסר אצל כל ספק קרוב ומה צריך להפריד
  const wantedItems = basket.items.filter((i) => i.monthlyQuantity > 0);
  const productName = new Map(basket.items.map((i) => [i.productId, i.product.name]));
  const split = splitAdvice(
    wantedItems.map((i) => ({ productId: i.productId, name: i.product.name })),
    rows
      .map((r) => ({
        supplierId: r.supplierId,
        supplierName: r.supplierName,
        minOrderAgorot: r.supplier.minOrderAgorot,
        lines: r.quote.share.lines,
        totalAgorot: r.quote.share.totalAgorot,
      }))
      .concat(
        analysis.belowMinimum.map((b) => ({
          supplierId: b.supplierId,
          supplierName: b.supplierName,
          minOrderAgorot: b.minOrderAgorot,
          lines: b.share.lines,
          totalAgorot: b.share.totalAgorot,
          belowMinimum: true,
        })),
      ),
    basket.deliveriesPerMonth,
  );
  const unitOf = new Map(basket.items.map((i) => [i.productId, UNIT_LABEL[i.product.unit]]));
  // המחירים שהלקוח משלם היום מול ההצעה הזולה במערכת לכל מוצר
  const paid = paidComparison(basket, analysis);
  const yourSupplier = basket.currentSupplier?.companyName ?? basket.currentSupplierName;
  // החלוקה של ההמלצה לפי סוג מוצר (תת-תחום), כדי שיהיה ברור לאיזה ספק הולך כל חלק מהסל
  const categoryOf = new Map(basket.items.map((i) => [i.productId, i.product.category.name]));
  const groups = new Map<
    string,
    {
      category: string;
      suppliers: Set<string>;
      products: string[];
      totalAgorot: number;
    }
  >();
  for (const share of (result.recommended ?? result.lowestCost)?.suppliers ?? []) {
    for (const line of share.lines) {
      const category = categoryOf.get(line.productId) ?? "אחר";
      const g = groups.get(category) ?? {
        category,
        suppliers: new Set(),
        products: [],
        totalAgorot: 0,
      };
      g.suppliers.add(share.supplierName);
      g.products.push(line.productName);
      g.totalAgorot += line.lineTotalAgorot;
      groups.set(category, g);
    }
  }
  const routing = [...groups.values()]
    .map((g) => ({ ...g, suppliers: [...g.suppliers] }))
    .sort((a, b) => b.totalAgorot - a.totalAgorot);

  // השורה התחתונה: ההמלצה, החיסכון, ולמי לשלוח הודעה
  const plan = result.recommended ?? result.lowestCost;
  const saving =
    paid.monthlySavingAgorot > 0
      ? { agorot: paid.monthlySavingAgorot, against: "מול המחירים שמילאתם" }
      : current && current.quote.gapAgorot > 0
        ? {
            agorot: current.quote.gapAgorot,
            against: `מול ${current.supplierName}`,
          }
        : null;
  // יש בהשוואה ספק שהעסק עוד לא פנה אליו (ולכן מוצג בלי שם)
  const anonymousShown =
    rows.some((r) => !namer.known(r.supplierId)) || analysis.belowMinimum.some((b) => !namer.known(b.supplierId));
  // חלון "שליחת פנייה לספק" בראש הדף: הספקים מההשוואה, המומלץ ראשון, ומה מונע שליחה לכל אחד
  const [profile, verification, usedSuppliers, openInquiries] = await Promise.all([
    customerProfile(customer.id, basket),
    inquiryVerification(customer, session.userId),
    basketInquirySuppliers(basket.id),
    db.negotiationRequest.findMany({
      where: { customerId: customer.id, status: { in: OPEN_INQUIRY } },
      select: { supplierId: true },
    }),
  ]);
  const openWith = new Set(openInquiries.map((o) => o.supplierId));
  const recommendedId = plan?.suppliers[0]?.supplierId ?? null;
  const dialogRows = [...rows]
    .sort(
      (a, b) =>
        Number(b.supplierId === recommendedId) - Number(a.supplierId === recommendedId) ||
        b.snapshot.lines.length - a.snapshot.lines.length ||
        a.quote.share.totalAgorot - b.quote.share.totalAgorot,
    )
    .slice(0, 6);
  const dialogSuppliers: DialogSupplier[] = await Promise.all(
    dialogRows.map(async (r) => {
      const gate = await leadGate(r.supplierId, r.snapshot.totalAgorot);
      const blocked = openWith.has(r.supplierId)
        ? "כבר שלחתם לספק הזה פנייה, והיא ממתינה לתשובה"
        : basketLimitReached(usedSuppliers, r.supplierId)
          ? BASKET_LIMIT_MESSAGE
          : gate.ok
            ? null
            : gate.reason;
      return {
        supplierId: r.supplierId,
        name: r.supplierName,
        totalAgorot: r.quote.share.totalAgorot,
        covered: r.snapshot.lines.length,
        seen: seenQuote(r.snapshot.lines, r.snapshot.totalAgorot),
        blocked,
      };
    }),
  );
  const sections = [
    comparison && lastRun ? { id: "changes", label: "מה השתנה" } : null,
    { id: "options", label: "שלוש אפשרויות" },
    paid.lines.length > 0 ? { id: "prices", label: "המחירים שלכם" } : null,
    ranked.length > 0 || analysis.belowMinimum.length > 0 ? { id: "suppliers", label: "ספקים מתאימים" } : null,
    routing.length > 0 ? { id: "routing", label: "ספק לכל סוג מוצר" } : null,
    { id: "items", label: `המוצרים (${basket.items.length})` },
  ].filter((x) => x !== null);

  // סל קטן ממינימום ההזמנה של ספקים: הודעה בולטת בראש הדף, עם כמה להוסיף ומה לעשות
  const belowMin = minimumGap(
    analysis.belowMinimum.map((b) => ({ minOrderAgorot: b.minOrderAgorot, productsAgorot: b.share.productsAgorot })),
    basket.deliveriesPerMonth,
  );
  const noSupplierFits = !result.lowestCost;
  // הספקים שלא עוברים את מינימום ההזמנה מוצגים בכל זאת בהשוואה, עם כמה חסר לכל אספקה
  const belowCards = analysis.belowMinimum
    .map((b) => {
      const perDelivery = b.share.productsAgorot / Math.max(1, basket.deliveriesPerMonth);
      return {
        supplierId: b.supplierId,
        supplierName: b.supplierName,
        totalAgorot: b.share.totalAgorot,
        covered: b.share.lines.length,
        minOrderAgorot: b.minOrderAgorot,
        perDeliveryAgorot: Math.round(perDelivery),
        missingAgorot: Math.max(0, Math.ceil(b.minOrderAgorot - perDelivery)),
      };
    })
    .sort((a, b) => b.covered - a.covered || a.totalAgorot - b.totalAgorot);

  // כל ספק בעמודה משלו, זה לצד זה: שלושה, או כל הספקים הקרובים במחיר (עד ₪200) כשיש יותר משלושה
  const shownSuppliers = suppliersToShow(ranked);
  const supplierCard = (r: (typeof ranked)[number], i: number) => (
    <li
      key={r.supplierId}
      className={`flex min-w-0 flex-col gap-3 rounded-lg border p-4 ${i === 0 ? "border-accent bg-accent-soft/40" : "border-border"}`}
    >
      <div className="flex items-start gap-2">
        <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-background text-sm font-semibold">
          {i + 1}
        </span>
        <div className="min-w-0">
          <p className="font-medium">
            {r.supplierName}
            <VerifiedBadge supplierId={r.supplierId} />
          </p>
          <div className="mt-1 flex flex-wrap gap-1">
            {r.promiseBadge && (
              <span className="rounded bg-good-soft px-2 py-0.5 text-xs text-good">{r.promiseBadge}</span>
            )}
            {r.supplierId === basket.currentSupplierId && (
              <span className="rounded bg-background px-2 py-0.5 text-xs text-muted">הספק שלכם</span>
            )}
            {r.labels.map((l) => (
              <span key={l} className="rounded bg-accent px-2 py-0.5 text-xs text-accent-ink">
                {l}
              </span>
            ))}
          </div>
        </div>
      </div>
      <div>
        <span className="text-2xl font-bold">{shekels(r.totalAgorot)}</span>
        <span className="block text-xs text-muted">לחודש ל-{r.covered} מוצרים</span>
      </div>
      <div className="flex items-center gap-2" aria-label={`התאמה ${r.score}%`}>
        <span className="h-2 flex-1 overflow-hidden rounded-full bg-background">
          <span className="block h-full rounded-full bg-accent" style={{ width: `${r.score}%` }} />
        </span>
        <span className="shrink-0 text-xs text-muted">התאמה {r.score}%</span>
      </div>
      <ul className="flex flex-col gap-0.5 text-sm text-muted">
        {r.reasons.map((reason) => (
          <li key={reason}>· {reason}</li>
        ))}
      </ul>
      <OfferFacts
        supplierId={r.supplierId}
        totalAgorot={r.totalAgorot}
        lines={rows.find((row) => row.supplierId === r.supplierId)?.quote.share.lines ?? []}
      />
      <div className="mt-auto">
        <SendToSupplierLink href={`/customer/baskets/${basket.id}/inquiry/${r.supplierId}`} />
      </div>
    </li>
  );

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">{basket.name}</h1>
          <p className="text-sm text-muted">
            {SOURCE_LABEL[basket.source]}
            {yourSupplier ? ` · הספק שלכם היום: ${yourSupplier}` : ""} · {basket.items.length} מוצרים ·{" "}
            {basket.deliveriesPerMonth} אספקות בחודש · נוצר {date(basket.createdAt)}
          </p>
          <p className="text-sm text-muted">
            {volume
              ? `היקף רכש: ${volume.label} בחודש. מדרגות המחיר אצל כל ספק חושבו לפי ההיקף הזה (לפי הגבול התחתון).`
              : "מדרגות המחיר חושבו לפי הסל בלבד. אם אתם קונים יותר בחודש, עדכנו את היקף הרכש בעריכת הסל."}
          </p>
        </div>
        <div data-needs="buy" className="flex flex-wrap items-center gap-4 text-sm">
          <SendInquiryDialog
            basketId={basket.id}
            itemCount={basket.items.length}
            suppliers={dialogSuppliers}
            defaultSupplierId={recommendedId}
            businessName={customer.businessName}
            contact={{
              address: profile.address ?? "",
              contactName: profile.contactName ?? "",
              phone: profile.phone ?? "",
            }}
            consentText={CONSENT_TEXT}
            defaultMessage={`שלום, אנחנו ${customer.businessName} ומעוניינים לעבוד איתכם על הסל החודשי שלנו. נשמח שתיצרו קשר.`}
            loadedAt={Date.now()}
            verification={verification}
          />
          <Link href={`/customer/baskets/${basket.id}/edit`} className="text-accent-text hover:underline">
            עריכת הסל
          </Link>
          <DeleteBasketButton basketId={basket.id} name={basket.name} action={deleteBasket} />
        </div>
      </div>
      {ownProducts.length > 0 && (
        <p className="rounded-lg border border-border bg-surface px-4 py-3 text-sm text-muted">
          {RESTRICTED_NOTE}: {ownProducts.join(", ")}.
        </p>
      )}

      {customer.kosherRequired !== "NONE" && (
        <p className="rounded-lg border border-border bg-surface px-4 py-3 text-sm text-muted">
          מוצגים רק מוצרים ש{customer.kosherRequired === "MEHADRIN" ? "הספק סימן ככשרים למהדרין" : "הספק סימן ככשרים"}.{" "}
          <Link href="/customer/profile#kosher" className="text-accent-text underline">
            שינוי דרישת הכשרות
          </Link>
        </p>
      )}

      {invoice && (
        <div className="flex flex-col gap-2 rounded-md border border-border bg-surface px-4 py-3 text-sm sm:flex-row sm:items-center sm:justify-between">
          <p className="text-muted">
            הסל נבנה מחשבונית. השורות שקראנו ממנה נשמרות עד {retentionEnd(invoice.createdAt)} ואז נמחקות אוטומטית. הסל
            עצמו נשאר.
          </p>
          <ConfirmForm
            needs="buy"
            action={deleteInvoice}
            fields={{ id: invoice.id, back: `/customer/baskets/${basket.id}` }}
            confirm="למחוק עכשיו את השורות שנקראו מהחשבונית? הסל לא יימחק."
          >
            מחיקת החשבונית עכשיו
          </ConfirmForm>
        </div>
      )}

      {checked && (
        <p role="status" className="rounded-md bg-accent-soft px-4 py-3 text-sm">
          {checked === "saved" ? "הסל נשמר והופיע בסרגל. " : ""}המחירים של היום נשמרו. בכניסה הבאה תראו כאן מה השתנה אצל
          כל ספק מאז היום.
        </p>
      )}

      {belowMin && (
        <section
          role="alert"
          aria-labelledby="below-minimum"
          className={`flex flex-col gap-3 rounded-lg p-5 ${noSupplierFits ? "border-2 border-danger bg-surface" : "border-2 border-accent bg-accent-soft"}`}
        >
          <h2 id="below-minimum" className="flex items-center gap-2 text-lg font-bold">
            <span aria-hidden="true">⚠️</span>
            {noSupplierFits
              ? "הסל קטן ממינימום ההזמנה של הספקים: הוסיפו מוצרים כדי להזמין"
              : belowMin.count === 1
                ? "עוד ספק אחד יכול להתאים לסל אם תגדילו את ההזמנה"
                : `עוד ${belowMin.count} ספקים יכולים להתאים לסל אם תגדילו את ההזמנה`}
          </h2>
          <p>
            כל אספקה שלכם שווה בערך <strong>{shekels(belowMin.perDeliveryAgorot)}</strong>, והספקים דורשים מינימום של{" "}
            <strong>
              {belowMin.lowestMinAgorot === belowMin.highestMinAgorot
                ? shekels(belowMin.lowestMinAgorot)
                : `${shekels(belowMin.lowestMinAgorot)} עד ${shekels(belowMin.highestMinAgorot)}`}
            </strong>{" "}
            לאספקה. הוסיפו מוצרים בעוד <strong>{shekels(belowMin.missingAgorot)}</strong> לכל אספקה, ולפחות ספק אחד
            {noSupplierFits ? "" : " נוסף"} יתאים.{" "}
            <a href="#suppliers" className="text-accent-text underline">
              {noSupplierFits ? "ההשוואה בינתיים" : "הספקים האלה בהשוואה"}
            </a>
          </p>
          <div className="flex flex-wrap items-center gap-3" data-needs="buy">
            <Link
              href={`/customer/baskets/${basket.id}/edit`}
              className="rounded-full bg-accent px-4 py-2 text-sm font-medium text-accent-ink"
            >
              הוספת מוצרים לסל
            </Link>
            {belowMin.deliveriesThatFit !== null && (
              <span className="text-sm">
                או: פחות אספקות בחודש. עם {belowMin.deliveriesThatFit}{" "}
                {belowMin.deliveriesThatFit === 1 ? "אספקה" : "אספקות"} בחודש במקום {basket.deliveriesPerMonth}, כל
                הזמנה גדולה מספיק.{" "}
                <Link href={`/customer/baskets/${basket.id}/edit`} className="text-accent-text underline">
                  שינוי בעריכת הסל
                </Link>
              </span>
            )}
          </div>
        </section>
      )}

      {plan && (
        <section aria-labelledby="bottom-line" className="rounded-lg border border-accent bg-surface p-5">
          <h2 id="bottom-line" className="mb-3 font-semibold">
            השורה התחתונה
          </h2>
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <p className="text-sm text-muted">{result.recommended ? "ההמלצה שלנו" : "האפשרות הזולה"}</p>
              <p className="text-3xl font-bold">{shekels(plan.totalAgorot)}</p>
              <p className="text-xs text-muted">
                לחודש, ללא מע״מ, אצל {plan.suppliers.map((s) => s.supplierName).join(" + ")}
              </p>
            </div>
            {current ? (
              <div>
                <p className="text-sm text-muted">הספק שלכם היום</p>
                <p className="text-3xl font-bold">{shekels(current.quote.share.totalAgorot)}</p>
                <p className="text-xs text-muted">לחודש לפי המחירון של {current.supplierName}</p>
              </div>
            ) : (
              basket.currentSupplierId && (
                <div>
                  <p className="text-sm text-muted">הספק שלכם היום</p>
                  <p className="text-sm text-muted">
                    לא הצלחנו לתמחר את הסל אצלו (ייתכן שהסל קטן ממינימום ההזמנה שלו).
                  </p>
                </div>
              )
            )}
            <div className="rounded-lg bg-accent-soft p-3">
              <p className="text-sm">חיסכון אפשרי</p>
              <p className="text-3xl font-bold text-good">{saving ? shekels(saving.agorot) : "אין"}</p>
              <p className="text-xs text-muted">
                {saving
                  ? `בחודש ${saving.against}, ${shekels(saving.agorot * 12)} בשנה`
                  : "המחירים שלכם כבר טובים לסל הזה. אפשר עדיין לבקש הצעה."}
              </p>
            </div>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            {plan.suppliers
              .filter((s) => s.supplierId !== basket.currentSupplierId)
              .map((s) => (
                <SendToSupplierLink
                  key={s.supplierId}
                  href={`/customer/baskets/${basket.id}/inquiry/${s.supplierId}`}
                  label={namer.known(s.supplierId) ? `הודעה ל${s.supplierName}` : `השאירו פנייה ל${s.supplierName}`}
                />
              ))}
          </div>
          {anonymousShown && <p className="mt-3 text-xs text-muted">{ANONYMOUS_NOTE}</p>}
        </section>
      )}

      <nav aria-label="חלקי הדף" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 text-sm">
        {sections.map((x) => (
          <a
            key={x.id}
            href={`#${x.id}`}
            className="shrink-0 rounded-full border border-border bg-surface px-3 py-1 text-muted hover:border-accent hover:text-accent-text"
          >
            {x.label}
          </a>
        ))}
      </nav>

      {comparison && lastRun && (
        <Card id="changes" title={`מה השתנה מאז הבדיקה ב-${date(lastRun.createdAt)}`}>
          <div className="flex flex-col gap-3 text-sm">
            {comparison.lowestDeltaAgorot !== null && (
              <p>
                העלות הזולה ביותר לסל: {shekels(lastRun.bestCostAgorot)} ←{" "}
                <strong>{shekels(result.lowestCost?.totalAgorot ?? 0)}</strong> (
                <Delta agorot={comparison.lowestDeltaAgorot} />)
              </p>
            )}
            {comparison.changes.length === 0 ? (
              <p className="text-muted">אף ספק לא שינה מחיר לסל שלכם.</p>
            ) : (
              <ul className="divide-y divide-border">
                {comparison.changes.map((c) => (
                  <li key={c.supplierId} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <span>
                      {c.name}
                      {c.supplierId === basket.currentSupplierId && <span className="text-muted"> (הספק שלכם)</span>}
                    </span>
                    <span>
                      {c.kind === "changed" && (
                        <>
                          {shekels(c.beforeAgorot!)} ← {shekels(c.afterAgorot!)} ·{" "}
                          <Delta agorot={c.afterAgorot! - c.beforeAgorot!} />
                        </>
                      )}
                      {c.kind === "new" && (
                        <span className="text-accent-text">הצעה חדשה: {shekels(c.afterAgorot!)}</span>
                      )}
                      {c.kind === "gone" && <span className="text-muted">כבר לא מציע את המוצרים האלה</span>}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <form action={recordCheck} data-needs="buy">
              <input type="hidden" name="basketId" value={basket.id} />
              <button className="text-sm text-accent-text hover:underline">
                סימון כנבדק: ההשוואה הבאה תהיה מול המחירים של היום
              </button>
            </form>
          </div>
        </Card>
      )}

      {!result.lowestCost && !belowMin && (
        <p className="rounded-md border border-border bg-surface px-4 py-3 text-sm">
          אף ספק או שילוב ספקים לא מתאים לסל כרגע. לרוב זה קורה כשההזמנה לכל אספקה קטנה ממינימום ההזמנה של הספקים: נסו
          פחות אספקות בחודש, כמויות גדולות יותר, או להוסיף מוצרים.{" "}
          <Link href={`/customer/baskets/${basket.id}/edit`} className="text-accent-text">
            עריכת הסל
          </Link>
        </p>
      )}

      <h2 id="options" className="scroll-mt-4 font-semibold">
        שלוש אפשרויות לסל
      </h2>
      <div className="grid gap-4 md:grid-cols-3">
        <PlanCard title="המלצה" plan={result.recommended} productName={productName} />
        <PlanCard title="העלות הנמוכה ביותר" plan={result.lowestCost} productName={productName} />
        <PlanCard title="ספק יחיד" plan={result.singleSupplier} productName={productName} />
      </div>
      <p className="-mt-2 text-xs text-muted">
        כל המחירים ללא מע״מ. נבדקו {result.evaluatedCombinations} צירופי ספקים. אחרי ששולחים פנייה לספק, המחירים שבהצעה
        נשמרים לכם {LOCK_DAYS} ימים.
      </p>

      {split && <SplitAdviceCard advice={split} basketId={basket.id} unitOf={(id) => unitOf.get(id) ?? "יחידה"} />}

      {!basket.savedAt && (
        <div
          data-needs="buy"
          className="flex flex-col gap-3 rounded-lg border border-accent bg-accent-soft p-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <div>
            <p className="font-medium">שמירת הסל לבדיקה חודשית</p>
            <p className="text-sm text-muted">
              נשמור את המחירים של היום. בכל חודש תיכנסו מהסרגל ותראו אם ספק מתחרה שינה מחיר או אם יש היום אפשרות זולה
              יותר.
            </p>
          </div>
          <form action={recordCheck} data-needs="buy">
            <input type="hidden" name="basketId" value={basket.id} />
            <button className="whitespace-nowrap rounded-full bg-accent px-4 py-2 text-sm font-medium text-accent-ink">
              שמירת הסל
            </button>
          </form>
        </div>
      )}

      {analysis.brandChoices.length > 0 && (
        <Card title="המותגים שביקשתם">
          <div className="flex flex-col gap-3">
            <p className="text-sm text-muted">
              בכל מוצר שבחרתם לו מותג ההשוואה כוללת רק את המותג הזה. כשיש מוצר דומה ממותג אחר שזול יותר, נראה אותו כאן
              כדי שתחליטו בעצמכם.
            </p>
            <BrandChoices choices={analysis.brandChoices} />
          </div>
        </Card>
      )}

      {paid.lines.length > 0 && (
        <Card id="prices" title="המחירים שלכם היום מול המערכת">
          <div className="flex flex-col gap-4">
            {paid.monthlySavingAgorot > 0 ? (
              <div className="rounded-lg bg-accent-soft p-4">
                <p className="text-sm">
                  מצאנו מחיר טוב יותר ל-
                  {paid.suppliers.reduce((n, s) => n + s.products.length, 0)} מתוך {paid.lines.length} המוצרים שמילאתם
                  להם מחיר
                  {yourSupplier ? ` (מול ${yourSupplier})` : ""}
                </p>
                <p className="text-3xl font-bold text-good">חיסכון של עד {shekels(paid.monthlySavingAgorot)} בחודש</p>
                <p className="text-sm text-muted">
                  {shekels(paid.monthlySavingAgorot * 12)} בשנה. כולל מינימום ההזמנה של כל ספק, לפי{" "}
                  {basket.deliveriesPerMonth} אספקות בחודש.
                </p>
              </div>
            ) : (
              <p className="rounded-lg bg-background px-4 py-3 text-sm">
                {paid.blocked.length > 0
                  ? "יש ספקים שזולים יותר ליחידה, אבל בגלל מינימום ההזמנה זה לא משתלם כרגע (פירוט למטה)."
                  : "המחירים שאתם משלמים היום טובים או שווים למה שיש כרגע במערכת."}{" "}
                אפשר עדיין לפנות לספק ולבקש הצעה.
              </p>
            )}

            <details className="group rounded-lg border border-border p-3">
              <summary className="cursor-pointer text-sm font-medium">
                <span className="group-open:hidden">הצגת</span>
                <span className="hidden group-open:inline">הסתרת</span> ההשוואה לכל מוצר ({paid.lines.length} מוצרים)
              </summary>
              <div className="mt-3 flex flex-col gap-3">
                <ProductComparison lines={paid.lines} currentSupplierId={basket.currentSupplierId} />
                <p className="text-xs text-muted">
                  מחיר קבוע: בלי תאריך סיום. מחיר עם תוקף: הספק התחייב אליו עד התאריך. מבצע: מחיר מוזל עד התאריך, ואחריו
                  חוזר המחיר הרגיל. תאריך עדכון באדום: עבר יותר מחודש, כדאי לוודא מול הספק. כל המחירים ללא מע״מ.
                </p>
              </div>
            </details>

            {paid.suppliers.length > 0 && (
              <div className="flex flex-col gap-2">
                <p className="font-medium">אפשרויות להוזלה אצל ספקים במערכת</p>
                <ul className="flex flex-col gap-2">
                  {paid.suppliers.map((s) => (
                    <li
                      key={s.supplierId}
                      className="flex flex-col gap-3 rounded-lg border border-border p-3 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0">
                        <p className="font-medium">
                          {s.supplierName}
                          <VerifiedBadge supplierId={s.supplierId} />
                          {s.supplierId === basket.currentSupplierId && (
                            <span className="ms-2 rounded bg-background px-2 py-0.5 text-xs text-muted">הספק שלכם</span>
                          )}
                        </p>
                        <p className="text-sm text-muted">
                          חיסכון של {shekels(s.monthlySavingAgorot)} בחודש על {s.products.join(", ")}
                        </p>
                        <CostBreakdown cost={s.cost} />
                        <div className="mt-2">
                          <OfferFacts
                            supplierId={s.supplierId}
                            totalAgorot={s.cost.totalAgorot}
                            lines={paid.lines
                              .filter((l) => s.productIds.includes(l.productId))
                              .flatMap((l) => l.offers.filter((o) => o.supplierId === s.supplierId))}
                          />
                        </div>
                      </div>
                      <SendToSupplierLink href={`/customer/baskets/${basket.id}/inquiry/${s.supplierId}`} />
                    </li>
                  ))}
                </ul>
                <p className="text-xs text-muted">
                  המחירים במערכת הם מהמחירון של כל ספק, לפי מדרגת ההיקף שלכם. ההוזלה תקפה אחרי שהספק מאשר אותה בתשובה
                  להודעה שלכם.
                </p>
              </div>
            )}
            <BlockedList items={paid.blocked} />
          </div>
        </Card>
      )}

      {(ranked.length > 0 || belowCards.length > 0) && (
        <Card id="suppliers" title="לאיזה ספקים הסל שלכם מכוון">
          <p className="mb-3 text-sm text-muted" hidden={ranked.length === 0}>
            הספקים שמתאימים לסל שסימנתם, מהמתאים ביותר: לפי כמה מהסל כל ספק מכסה, כמה הוא יקר מהחלופה הזולה לאותם
            מוצרים, ואמינות לפי ההעדפה שלכם ({PREFERENCE_LABEL[customer.preference]}). המחיר הוא השיקול העיקרי; תשובות
            לקוחות לשאלה &quot;הספק עמד במה שהבטיח?&quot; משפיעות במשקל קטן, ורק מ-5 תשובות.
          </p>
          {ranked.some((r) => r.movedByPromises) && (
            <p role="note" className="mb-3 rounded-md bg-accent-soft px-3 py-2 text-sm">
              שימו לב: תשובות של לקוחות אחרים לשאלה &quot;הספק עמד במה שהבטיח?&quot; שינו את הסדר ברשימה הזו לעומת חישוב
              בלעדיהן. הסיבה מופיעה ליד כל ספק שזז.
            </p>
          )}
          <ol className={`grid gap-3 ${SUPPLIER_COLUMNS[Math.min(shownSuppliers.shown.length, 5)]}`}>
            {shownSuppliers.shown.map((r) => supplierCard(r, ranked.indexOf(r)))}
          </ol>
          {shownSuppliers.more.length > 0 && (
            <details className="mt-3">
              <summary className="cursor-pointer text-sm font-medium text-accent-text">
                {shownSuppliers.more.length === 1 ? "עוד ספק אחד" : `עוד ${shownSuppliers.more.length} ספקים`}
              </summary>
              <ol className={`mt-3 grid gap-3 ${SUPPLIER_COLUMNS[Math.min(shownSuppliers.more.length, 3)]}`}>
                {shownSuppliers.more.map((r) => supplierCard(r, ranked.indexOf(r)))}
              </ol>
            </details>
          )}
          {belowCards.length > 0 && (
            <div className={ranked.length > 0 ? "mt-5 border-t border-border pt-4" : ""}>
              <h3 className="mb-1 font-semibold">
                {ranked.length > 0 ? "ספקים שיתאימו כשתגדילו את ההזמנה" : "כך הסל שלכם נראה אצל הספקים"}
              </h3>
              <p className="mb-3 text-sm text-muted">
                המחירים כבר כאן, אבל ההזמנה לכל אספקה קטנה ממינימום ההזמנה של הספקים האלה. הוסיפו מוצרים או הפחיתו
                אספקות בחודש, והם ייכנסו להשוואה המלאה.
              </p>
              <ol className={`grid gap-3 ${SUPPLIER_COLUMNS[Math.min(belowCards.length, 5)]}`}>
                {belowCards.map((b) => (
                  <li key={b.supplierId} className="flex min-w-0 flex-col gap-2 rounded-lg border-2 border-dashed border-danger/60 p-4">
                    <p className="font-medium">
                      {b.supplierName}
                      <VerifiedBadge supplierId={b.supplierId} />
                    </p>
                    <div>
                      <span className="text-2xl font-bold">{shekels(b.totalAgorot)}</span>
                      <span className="block text-xs text-muted">לחודש ל-{b.covered} מוצרים</span>
                    </div>
                    <p className="rounded-md bg-background px-3 py-2 text-sm">
                      מינימום {shekels(b.minOrderAgorot)} לאספקה. אצלכם {shekels(b.perDeliveryAgorot)}:{" "}
                      <strong className="text-danger">חסרים {shekels(b.missingAgorot)} לכל אספקה</strong>
                    </p>
                    <div className="mt-auto" data-needs="buy">
                      <Link
                        href={`/customer/baskets/${basket.id}/edit`}
                        className="inline-block rounded-full border border-accent px-4 py-2 text-sm font-medium text-accent-text"
                      >
                        הוספת מוצרים לסל
                      </Link>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </Card>
      )}

      {routing.length > 0 && (
        <details id="routing" className="scroll-mt-4 rounded-lg border border-border bg-surface p-5">
          <summary className="cursor-pointer font-semibold">איזה ספק לכל סוג מוצר ({routing.length} סוגים)</summary>
          <p className="my-3 text-sm text-muted">
            לפי ההמלצה: כל קבוצת מוצרים הולכת לספק שמשתלם לה, למשל ירקות שורש לספק אחד וירוקים לספק שמתמחה בהם.
          </p>
          <ul className="divide-y divide-border text-sm">
            {routing.map((g) => (
              <li key={g.category} className="flex flex-wrap items-start justify-between gap-2 py-2">
                <div className="min-w-0">
                  <p className="font-medium">{g.category}</p>
                  <p className="text-xs text-muted">{g.products.join(", ")}</p>
                </div>
                <div className="text-end">
                  <p>{g.suppliers.join(" + ")}</p>
                  <p className="text-xs text-muted">{shekels(g.totalAgorot)} לחודש</p>
                </div>
              </li>
            ))}
          </ul>
        </details>
      )}

      <details id="items" className="scroll-mt-4 rounded-lg border border-border bg-surface p-5">
        <summary className="cursor-pointer font-semibold">המוצרים בסל ({basket.items.length})</summary>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[24rem] text-sm">
            <thead className="text-muted">
              <tr>
                <th className="pb-2 text-start font-normal">מוצר</th>
                <th className="pb-2 text-start font-normal">כמות בחודש</th>
                <th className="pb-2 text-start font-normal">מחיר היום</th>
              </tr>
            </thead>
            <tbody>
              {basket.items.map((i) => (
                <tr key={i.id} className="border-t border-border">
                  <td className="py-2">{i.product.name}</td>
                  <td className="py-2">
                    {i.monthlyQuantity} {UNIT_LABEL[i.product.unit]}
                  </td>
                  <td className="py-2">
                    {i.currentUnitPriceAgorot !== null ? shekels(i.currentUnitPriceAgorot, 2) : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
