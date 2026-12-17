import { RepliesLeft } from "@/components/replies-left";
import { QuoteValidity } from "@/components/quote-validity";
import { Needs } from "@/components/needs";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Card } from "@/components/form";
import { ReportButton } from "@/components/report/report-button";
import { QuoteTable } from "@/components/quote-table";
import { SaleMark } from "@/components/price-badge";
import { isDealSnapshot } from "@/lib/customer/deals";
import { requireRole } from "@/lib/auth/current";
import { db } from "@/lib/db";
import { shekels } from "@/lib/format";
import { CONTACT_HIDDEN_NOTE, isCustomerProfile, isQuoteSnapshot, profileRows } from "@/lib/inquiries";
import { canCancel, inquiryStage, offerStageNote } from "@/lib/offer-status";
import { OfferReasonAction, OfferStatus } from "@/components/offer-actions";
import { confirmFirstOrder, withdrawOffer } from "../../actions";
import { ConfirmForm } from "@/components/confirm-form";
import { HOLD_STATE_LABEL, holdState } from "@/lib/payments/holds";
import { supplierForUser } from "@/lib/supplier/catalog";
import { CustomerReviewForm } from "./customer-review-form";
import { ReplyForm } from "./reply-form";
import { GuaranteeBanner } from "@/components/guarantee-banner";

export default async function SupplierInquiry({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ reviewed?: string }>;
}) {
  const { id } = await params;
  const { reviewed } = await searchParams;
  const session = await requireRole("SUPPLIER");
  const supplier = await supplierForUser(session.userId);
  const inquiry = await db.negotiationRequest.findFirst({
    where: { id, supplierId: supplier.id },
    include: {
      customer: {
        include: {
          region: true,
          users: {
            select: { name: true, email: true, phone: true },
            orderBy: [{ isManager: "desc" }, { createdAt: "asc" }],
            take: 1,
          },
        },
      },
    },
  });
  if (!inquiry) notFound();
  // פתיחת פנייה חדשה מסמנת אותה כנקראה
  if (inquiry.status === "SENT") {
    await db.negotiationRequest.update({ where: { id }, data: { status: "READ" } });
    inquiry.status = "READ";
  }
  const { customer } = inquiry;
  const stage = inquiryStage(inquiry);
  const myReview = await db.customerReview.findUnique({
    where: { supplierId_customerId: { supplierId: supplier.id, customerId: customer.id } },
  });
  // איש הקשר כפי שנשלח עם הפנייה; לפניות ישנות בלי פרטים שמורים, מנהל העסק
  const sent = isCustomerProfile(inquiry.customerProfile) ? inquiry.customerProfile : null;
  // פרטי הקשר נחשפים לספק רק אחרי שהלקוח קיבל את ההצעה
  const revealed = inquiry.outcome === "ACCEPTED";
  const contact = !revealed
    ? null
    : sent?.email != null
      ? { name: sent.contactName ?? "", email: sent.email, phone: sent.phone }
      : customer.users[0];
  const deal = isDealSnapshot(inquiry.deal) ? inquiry.deal : null;
  const hold = revealed
    ? await db.cardHold.findFirst({
        where: { inquiryId: inquiry.id, status: { in: ["AUTHORIZED", "RELEASED", "CAPTURED"] } },
        orderBy: { createdAt: "desc" },
      })
    : null;
  const holdNow = hold ? holdState(hold) : null;
  const gapPct = inquiry.gapAgorot ? (inquiry.gapAgorot / (inquiry.totalAgorot - inquiry.gapAgorot)) * 100 : 0;

  return (
    <div className="flex flex-col gap-4">
      <div>
        <Link href="/supplier/inquiries" className="text-sm text-muted hover:text-foreground">
          → כל הפניות
        </Link>
        <h1 className="text-2xl font-bold">פנייה מ{customer.businessName}</h1>
        <p className="text-sm text-muted">
          {customer.businessType} · {customer.city} · {customer.region.name} ·{" "}
          {inquiry.createdAt.toLocaleDateString("he-IL")}
        </p>
      </div>
      <GuaranteeBanner side="SUPPLIER" inquiryId={inquiry.id} />

      <OfferStatus stage={stage} note={offerStageNote(stage, "SUPPLIER", inquiry)}>
        {canCancel(stage, "SUPPLIER") && (
          <OfferReasonAction
            needs="reply"
            action={withdrawOffer}
            fields={{ id: inquiry.id, kind: "inquiry" }}
            label="ביטול ההצעה"
            confirm="לבטל את ההצעה"
            placeholder="למה? (לא חובה, הלקוח יראה)"
          />
        )}
      </OfferStatus>

      {hold && (
        <div className="flex flex-col gap-2 rounded-lg border border-accent bg-accent-soft p-4 text-sm sm:flex-row sm:items-center sm:justify-between">
          <p>
            <strong>הלקוח אישר את ההזמנה הראשונה באשראי ✓</strong> מסגרת של {shekels(hold.amountAgorot)} כולל מע״מ
            {holdNow === "active"
              ? `, תפוסה עד ${hold.expiresAt?.toLocaleDateString("he-IL")}`
              : ` · ${HOLD_STATE_LABEL[holdNow!]}`}
            . זו לא העברת כסף אליכם: את ההזמנה הלקוח משלם לכם כרגיל.
          </p>
          {holdNow === "active" && (
            <ConfirmForm
              needs="reply"
              action={confirmFirstOrder}
              fields={{ id: inquiry.id }}
              confirm="לאשר שההזמנה הראשונה סופקה? המסגרת של הלקוח תשתחרר."
              className="shrink-0 rounded-md border border-accent bg-surface px-3 py-1.5 text-accent-text"
            >
              ההזמנה הראשונה סופקה
            </ConfirmForm>
          )}
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-3">
        {deal ? (
          <div className="rounded-lg bg-[#fde7d9] p-4 text-sm md:col-span-2">
            <p className="text-muted">פנייה בעקבות מבצע</p>
            <p className="text-lg font-bold">
              <SaleMark />
              {deal.productName}
            </p>
            <p>{deal.dealText}</p>
            <p className="text-xs text-muted">
              {deal.pack}
              {deal.regularAgorot !== null && ` · מחיר רגיל ${shekels(deal.regularAgorot, 2)} ל${deal.unitLabel}`}
            </p>
            {deal.quantityPerOrder !== null && (
              <p className="mt-1">
                הלקוח מעוניין ב-<strong>{deal.quantityPerOrder.toLocaleString("he-IL")}</strong> {deal.unitLabel} בכל
                הזמנה{deal.deliveriesPerMonth ? `, ${deal.deliveriesPerMonth} הזמנות בחודש` : ""}.
              </p>
            )}
          </div>
        ) : (
          <>
            <div className="rounded-lg border border-border bg-surface p-4">
              <p className="text-sm text-muted">ההצעה שלכם ללקוח</p>
              <p className="text-2xl font-bold">{shekels(inquiry.totalAgorot)}</p>
              <p className="text-xs text-muted">לחודש, משלוח חינם, ללא מע״מ</p>
            </div>
            <div className="rounded-lg bg-accent-soft p-4">
              <p className="text-sm">הפער מול ספק מתחרה</p>
              <p className="text-2xl font-bold text-good">{inquiry.gapAgorot ? shekels(inquiry.gapAgorot) : "אין"}</p>
              <p className="text-xs text-muted">
                {inquiry.gapAgorot ? `${gapPct.toFixed(1)}% בחודש. שם המתחרה לא נחשף.` : "אתם הזולים ביותר לסל הזה"}
              </p>
            </div>
          </>
        )}
        <div className="rounded-lg border border-border bg-surface p-4 text-sm">
          <p className="text-muted">איש קשר</p>
          {contact ? (
            <>
              <p className="font-medium">{contact.name}</p>
              {contact.phone && (
                <a href={`tel:${contact.phone}`} className="block text-accent-text" dir="ltr">
                  {contact.phone}
                </a>
              )}
              <a href={`mailto:${contact.email}`} className="block text-accent-text" dir="ltr">
                {contact.email}
              </a>
            </>
          ) : revealed ? (
            <p>לא צוין</p>
          ) : (
            <p className="text-muted">
              הטלפון והאימייל יוצגו אחרי שהלקוח יקבל את ההצעה שלכם. עד אז עונים לו כאן, דרך המערכת.
            </p>
          )}
        </div>
      </div>

      {isCustomerProfile(inquiry.customerProfile) && (
        <Card title="פרטי הלקוח">
          <dl className="grid gap-x-6 gap-y-1.5 text-sm sm:grid-cols-2">
            {profileRows(inquiry.customerProfile, revealed ? "show" : "hide").map(([label, value]) => (
              <div key={label} className="flex gap-2">
                <dt className="w-32 shrink-0 text-muted">{label}</dt>
                <dd className="min-w-0 break-words">{value}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-3 text-xs text-muted">
            כפי שהלקוח מסר בהרשמה ובסל, ביום הפנייה.{revealed ? "" : ` ${CONTACT_HIDDEN_NOTE}`}
          </p>
        </Card>
      )}

      <Card title="ההודעה מהלקוח">
        <p className="whitespace-pre-line text-sm">{inquiry.message}</p>
      </Card>

      {isQuoteSnapshot(inquiry.quote) && (
        <Card title="ההצעה שהלקוח קיבל מהמערכת">
          <div className="mb-3">
            <QuoteValidity
              sentAt={inquiry.createdAt}
              audience="SUPPLIER"
              answered={Boolean(inquiry.repliedAt)}
              accepted={inquiry.outcome === "ACCEPTED"}
            />
          </div>
          <QuoteTable quote={inquiry.quote} />
        </Card>
      )}

      <Card title="התשובה שלכם">
        {inquiry.reply && (
          <div className="mb-4 rounded-md bg-background px-3 py-2 text-sm">
            <p className="text-xs text-muted">
              נשלחה {inquiry.repliedAt?.toLocaleDateString("he-IL")}
              {inquiry.validUntil && ` · בתוקף עד ${inquiry.validUntil.toLocaleDateString("he-IL")}`}
            </p>
            <p className="whitespace-pre-line">{inquiry.reply}</p>
          </div>
        )}
        {inquiry.outcome ? (
          <p className="text-sm text-muted">הפנייה הסתיימה, ואי אפשר לשלוח עליה הצעה חדשה.</p>
        ) : (
          <Needs p="reply" note>
            <RepliesLeft used={inquiry.replyCount} />
            <ReplyForm
              inquiryId={inquiry.id}
              hasReply={Boolean(inquiry.reply)}
              paymentTermsDays={inquiry.paymentTermsDays}
              hasValidity={Boolean(inquiry.validUntil)}
            />
          </Needs>
        )}
        <p className="mt-3 text-xs text-muted">
          ההזמנה עצמה נעשית ישירות מולכם. אפשר גם לעדכן מחירים ברשימת המוצרים, כך שההשוואות הבאות יציגו אותם.
        </p>
      </Card>

      <Card title={`ביקורת על ${customer.businessName}`}>
        <p className="mb-3 text-sm text-muted">
          איך היה לעבוד עם הלקוח? הביקורת מופיעה ללקוח באזור שלו, עם שם החברה שלכם. אפשר לעדכן אותה בכל זמן.
        </p>
        {reviewed && myReview && (
          <p role="status" className="mb-3 rounded-md bg-good-soft px-3 py-2 text-sm text-good">
            הביקורת נשמרה ומופיעה ללקוח.
          </p>
        )}
        <Needs p="reply" note>
          <CustomerReviewForm
            inquiryId={inquiry.id}
            customerId={customer.id}
            existing={
              myReview && {
                overall: myReview.overall,
                payment: myReview.payment,
                communication: myReview.communication,
                text: myReview.text,
              }
            }
          />
        </Needs>
      </Card>
      <ReportButton
        targetId={customer.id}
        targetName={customer.businessName}
        about="CUSTOMER"
        path={`/supplier/inquiries/${inquiry.id}`}
      />
    </div>
  );
}
