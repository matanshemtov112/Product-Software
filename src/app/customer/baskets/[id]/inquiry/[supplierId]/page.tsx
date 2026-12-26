import { requirePermission } from "@/lib/auth/permission-check";
import { responseStats, responseText } from "@/lib/inquiry-deadlines";
import { VerifiedBadge } from "@/components/verified-badge";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Card } from "@/components/form";
import { QuoteTable } from "@/components/quote-table";
import { ANONYMOUS_AREA_TEXT, supplierFacts, validityText } from "@/lib/customer/offer-facts";
import { requireRole } from "@/lib/auth/current";
import {
  BASKET_LIMIT_MESSAGE,
  basketInquirySuppliers,
  basketLimitReached,
  customerProfile,
  inquiryVerification,
} from "@/lib/customer/profile";
import { supplierNamer } from "@/lib/customer/anonymity";
import { CONSENT_TEXT, recordLeadEvent } from "@/lib/leads";
import { analyzeBasket, customerForUser, getBasket } from "@/lib/customer/quotes";
import { db } from "@/lib/db";
import { shekels } from "@/lib/format";
import { INQUIRY_STATUS_LABEL, OPEN_INQUIRY, profileRows } from "@/lib/inquiries";
import { supplierLogoUrl } from "@/lib/supplier/logo";
import { deliveryFrequencyFor, deliveryTermsFor } from "@/lib/coverage";
import { deliveryFrequencyText } from "@/lib/terms";
import { publicPaymentTerms } from "@/lib/terms";
import { InquiryForm } from "./inquiry-form";
import { seenQuote } from "@/lib/quote-changes";

export default async function InquiryPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; supplierId: string }>;
  searchParams: Promise<{ message?: string }>;
}) {
  const { id, supplierId } = await params;
  // טיוטה שהעוזר החכם הכין; הלקוח עדיין קורא, עורך ושולח בעצמו
  const draft = (await searchParams).message?.trim().slice(0, 1000) || null;
  const session = await requireRole("CUSTOMER");
  await requirePermission("buy", session.userId);
  const customer = await customerForUser(session.userId);
  const basket = await getBasket(customer.id, id);
  if (!basket) notFound();
  const row = (await analyzeBasket(basket.id)).rows.find((r) => r.supplierId === supplierId);
  if (!row) notFound();
  const profile = await customerProfile(customer.id, basket);
  // ספק שהעסק עוד לא מכיר מוצג בכינוי ("ספק ג׳"): בלי לוגו ובלי תיאור חופשי שעלולים לחשוף את שמו
  const known = (await supplierNamer(customer.id)).known(supplierId);
  const [verification, usedSuppliers] = await Promise.all([
    inquiryVerification(customer, session.userId),
    basketInquirySuppliers(basket.id),
  ]);
  const limitReached = basketLimitReached(usedSuppliers, supplierId);
  // פתיחת חלון הפנייה נספרת במשפך (לא זורק שגיאה)
  await recordLeadEvent({ kind: "FORM_OPENED", supplierId, customerId: customer.id, basketId: basket.id });
  const about = await db.supplier.findUnique({
    where: { id: supplierId },
    select: {
      description: true,
      openingHours: true,
      deliveryTerms: true,
      paymentTermsDays: true,
      paymentTermsPerCustomer: true,
      minOrderAgorot: true,
      logo: { select: { updatedAt: true } },
    },
  });
  const logoUrl = about && known ? supplierLogoUrl(supplierId, about.logo) : null;
  // תנאי האספקה באזור של הלקוח (לפי המפה של הספק), ואם אין, התנאים הכלליים
  const deliveryTerms = about ? await deliveryTermsFor(supplierId, customer, about.deliveryTerms) : null;
  const frequency = about ? deliveryFrequencyText(await deliveryFrequencyFor(supplierId, customer)) : null;
  const paidLines = row.snapshot.lines.filter((l) => l.customerPaidAgorot != null);
  const cheaperToday = paidLines.filter((l) => l.customerPaidAgorot! < l.unitPriceAgorot);
  const cheaperHere = paidLines.filter((l) => l.customerPaidAgorot! > l.unitPriceAgorot);
  const open = await db.negotiationRequest.findFirst({
    where: {
      customerId: customer.id,
      supplierId,
      status: { in: OPEN_INQUIRY },
    },
  });

  const gap = row.quote.gapAgorot;
  const baseMessage =
    (gap
      ? `שלום, אנחנו ${customer.businessName} ומעוניינים לעבוד איתכם. קיבלנו דרך המערכת את ההצעה שלכם לסל החודשי שלנו, ` +
        `אבל יש פער של ${shekels(gap)} בחודש מול ספק מתחרה. נשמח לשמוע אם תוכלו להתאים את המחיר.`
      : `שלום, אנחנו ${customer.businessName} ומעוניינים לעבוד איתכם על הסל החודשי שלנו. נשמח שתיצרו קשר.`) +
    (cheaperHere.length
      ? ` ראינו אצלכם במערכת מחיר טוב יותר ממה שאנחנו משלמים היום על ${cheaperHere.map((l) => l.productName).join(", ")}, ונשמח שתאשרו לנו אותו.`
      : "");
  // המשפט על מוצרים שהלקוח משלם עליהם פחות היום מתאים רק כשהוא בוחר לשתף את המחירים שלו
  const sharedMessage =
    baseMessage +
    (cheaperToday.length
      ? ` היום אנחנו משלמים פחות על ${cheaperToday.map((l) => l.productName).join(", ")}; המחירים מופיעים בהצעה.`
      : "");

  return (
    <div className="flex flex-col gap-4">
      <div>
        <Link href={`/customer/baskets/${basket.id}`} className="text-sm text-muted hover:text-foreground">
          → חזרה להשוואה
        </Link>
        <h1 className="text-2xl font-bold">השאירו פנייה לספק</h1>
        <p className="flex items-center gap-1 text-lg font-semibold">
          {row.supplierName}
          <VerifiedBadge supplierId={row.supplierId} />
        </p>
        <p className="text-sm text-muted">
          הספק יקבל את הפרטים מיד ויחזור אליכם. הוא מקבל את ההצעה, פרטי העסק ופרטי הקשר שתאשרו למטה וההערות שלכם
          {paidLines.length ? ". המחירים שאתם משלמים היום יישלחו רק אם תבחרו בזה" : ""}. שם הספק המתחרה ושם הספק הנוכחי
          שלכם לא נחשפים. השימוש באתר חינם לעסקים.
        </p>
      </div>

      {about && (
        <Card title="על הספק">
          <div className="flex items-start gap-4">
            {logoUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={logoUrl}
                alt={`הלוגו של ${row.supplierName}`}
                className="size-14 shrink-0 rounded-lg border border-border bg-white object-contain"
              />
            )}
            <dl className="grid min-w-0 flex-1 gap-x-6 gap-y-1.5 text-sm sm:grid-cols-2">
              {known && about.description && <dd className="text-foreground sm:col-span-2">{about.description}</dd>}
              {(
                [
                  ["שעות פעילות", about.openingHours],
                  ["מגיע אליכם", frequency],
                  ["תנאי אספקה", deliveryTerms],
                  ["מינימום הזמנה", about.minOrderAgorot ? shekels(about.minOrderAgorot) : "אין"],
                  ["תוקף ההצעה", validityText(row.quote.share.lines)],
                  // ספק שהעסק עוד לא פנה אליו: בלי שמות אזורים על המפה (עלולים לזהות ספק קטן)
                  ["אזור עבודה", known ? (await supplierFacts(supplierId))?.areaText : ANONYMOUS_AREA_TEXT],
                  ["תנאי תשלום", publicPaymentTerms(about)],
                  [
                    "זמן תגובה",
                    responseText((await responseStats([supplierId])).get(supplierId)) ?? "עוד אין מספיק פניות",
                  ],
                ] as const
              )
                .filter(([, v]) => v)
                .map(([k, v]) => (
                  <div key={k} className="flex gap-2">
                    <dt className="w-24 shrink-0 text-muted">{k}</dt>
                    <dd className="min-w-0 break-words">{v}</dd>
                  </div>
                ))}
            </dl>
          </div>
        </Card>
      )}

      <div className="grid gap-4 md:grid-cols-3">
        <div className="rounded-lg border border-border bg-surface p-4">
          <p className="text-sm text-muted">ההצעה של הספק</p>
          <p className="text-2xl font-bold">{shekels(row.quote.share.totalAgorot)}</p>
          <p className="text-xs text-muted">מחיר כולל לחודש, ללא מע״מ, משלוח חינם</p>
        </div>
        <div className="rounded-lg border border-border bg-surface p-4">
          <p className="text-sm text-muted">החלופה הזולה לאותם מוצרים</p>
          <p className="text-2xl font-bold">{shekels(row.quote.bestAlternativeAgorot)}</p>
          <p className="text-xs text-muted">מספק אחר או משילוב ספקים</p>
        </div>
        <div className="rounded-lg bg-accent-soft p-4">
          <p className="text-sm">פער מחיר</p>
          <p className="text-2xl font-bold text-good">{gap ? shekels(gap) : "אין"}</p>
          <p className="text-xs text-muted">
            {gap ? `${((gap / row.quote.bestAlternativeAgorot) * 100).toFixed(1)}% יותר בחודש` : "הספק כבר הזול ביותר"}
          </p>
        </div>
      </div>

      <Card title="ההצעה שקיבלתם">
        <QuoteTable quote={row.snapshot} />
      </Card>

      <Card title="הפרטים שיישלחו לספק">
        <dl className="grid gap-x-6 gap-y-1.5 text-sm sm:grid-cols-2">
          {profileRows(profile)
            .filter(([label]) => !["כתובת", "איש קשר", "טלפון"].includes(label))
            .map(([label, value]) => (
              <div key={label} className="flex gap-2">
                <dt className="w-32 shrink-0 text-muted">{label}</dt>
                <dd className="min-w-0 break-words">{value}</dd>
              </div>
            ))}
        </dl>
        <p className="mt-3 text-xs text-muted">
          הכתובת, איש הקשר והטלפון נערכים בטופס למטה ונשלחים לספק מיד עם הפנייה. לעדכון פרטי העסק:{" "}
          <Link href="/customer/profile" className="text-accent-text">
            פרטי העסק
          </Link>
          ; לעדכון ההיקף והאספקות:{" "}
          <Link href={`/customer/baskets/${basket.id}/edit`} className="text-accent-text">
            עריכת הסל
          </Link>
          .
        </p>
      </Card>

      <Card title="הפנייה לספק">
        {open ? (
          <p className="text-sm">
            כבר שלחתם פנייה לספק הזה ב-
            {open.createdAt.toLocaleDateString("he-IL")} (סטטוס: {INQUIRY_STATUS_LABEL[open.status]}).{" "}
            <Link href={`/customer/inquiries/${open.id}`} className="text-accent-text">
              לפנייה
            </Link>
          </p>
        ) : !verification.ok ? (
          <p role="alert" className="text-sm">
            {verification.reason}{" "}
            <Link href={verification.href} className="text-accent-text">
              {verification.linkText}
            </Link>
          </p>
        ) : limitReached ? (
          <p role="alert" className="text-sm">
            {BASKET_LIMIT_MESSAGE}{" "}
            <Link href="/customer/inquiries" className="text-accent-text">
              לפניות שלי
            </Link>
          </p>
        ) : (
          <InquiryForm
            basketId={basket.id}
            supplierId={supplierId}
            businessName={customer.businessName}
            contact={{
              address: profile.address ?? "",
              contactName: profile.contactName ?? "",
              phone: profile.phone ?? "",
            }}
            consentText={CONSENT_TEXT}
            defaultMessage={draft ?? baseMessage}
            sharedMessage={draft ?? sharedMessage}
            paidCount={paidLines.length}
            seen={seenQuote(row.snapshot.lines, row.snapshot.totalAgorot)}
            loadedAt={Date.now()}
          />
        )}
      </Card>
    </div>
  );
}
