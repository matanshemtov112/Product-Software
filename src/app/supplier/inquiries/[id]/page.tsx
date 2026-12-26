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
import { isCustomerProfile, isQuoteSnapshot, profileRows } from "@/lib/inquiries";
import { markSupplierOpened, notBillableLabel } from "@/lib/leads";
import { whatsappUrl } from "@/lib/whatsapp";
import { canCancel, inquiryStage, offerStageNote } from "@/lib/offer-status";
import { OfferReasonAction, OfferStatus } from "@/components/offer-actions";
import { confirmFirstOrder, withdrawOffer } from "../../actions";
import { ConfirmForm } from "@/components/confirm-form";
import { HOLD_STATE_LABEL, holdState } from "@/lib/payments/holds";
import { supplierForUser } from "@/lib/supplier/catalog";
import { ReplyForm } from "./reply-form";
import { ContactLink } from "./contact-link";
import { GuaranteeBanner } from "@/components/guarantee-banner";

export default async function SupplierInquiry({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await requireRole("SUPPLIER");
  const supplier = await supplierForUser(session.userId);
  const inquiry = await db.negotiationRequest.findFirst({
    where: { id, supplierId: supplier.id },
    include: {
      customer: {
        include: {
          region: true,
          users: {
            where: { deletedAt: null },
            select: { name: true, email: true, phone: true },
            orderBy: [{ isManager: "desc" }, { createdAt: "asc" }],
            take: 1,
          },
        },
      },
      lead: true,
    },
  });
  if (!inquiry) notFound();
  // הפתיחה הראשונה של הספק נספרת במשפך (פעם אחת)
  if (inquiry.lead && !inquiry.lead.supplierOpenedAt) await markSupplierOpened(inquiry.id, supplier.id);
  // פתיחת פנייה חדשה מסמנת אותה כנקראה
  if (inquiry.status === "SENT") {
    await db.negotiationRequest.update({
      where: { id },
      data: { status: "READ" },
    });
    inquiry.status = "READ";
  }
  const { customer } = inquiry;
  const stage = inquiryStage(inquiry);
  // איש הקשר כפי שנשלח עם הפנייה; לפניות ישנות בלי פרטים שמורים, מנהל העסק
  const sent = isCustomerProfile(inquiry.customerProfile) ? inquiry.customerProfile : null;
  // פרטי הקשר מוצגים לספק מיד: העסק אישר להעביר אותם כדי שהספק ייצור איתו קשר
  const accepted = inquiry.outcome === "ACCEPTED";
  const contact =
    sent?.email != null || sent?.phone != null
      ? { name: sent?.contactName ?? "", email: sent?.email ?? null, phone: sent?.phone ?? null }
      : (customer.users[0] ?? null);
  const waText = `שלום${contact?.name ? ` ${contact.name}` : ""}, כאן ${supplier.companyName}. קיבלנו את הפנייה של ${customer.businessName} ונשמח לדבר על הסל שלכם.`;
  const wa = contact?.phone ? whatsappUrl(contact.phone, waText) : null;
  const deal = isDealSnapshot(inquiry.deal) ? inquiry.deal : null;
  const hold = accepted
    ? await db.cardHold.findFirst({
        where: {
          inquiryId: inquiry.id,
          status: { in: ["AUTHORIZED", "RELEASED", "CAPTURED"] },
        },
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
        <p className="text-sm font-medium text-accent-text">פנייה מלקוח חדש</p>
        <h1 className="flex flex-wrap items-center gap-2 text-2xl font-bold">
          {customer.businessName}
          {customer.verifiedAt ? (
            <span className="rounded bg-good-soft px-2 py-0.5 text-sm font-medium text-good">עסק מאומת ✓</span>
          ) : (
            <span className="rounded bg-background px-2 py-0.5 text-sm font-normal text-muted">עסק טרם אומת</span>
          )}
        </h1>
        <p className="text-sm text-muted">
          {customer.businessType} · {customer.city} · {customer.region.name} ·{" "}
          {inquiry.createdAt.toLocaleDateString("he-IL")}
        </p>
      </div>
      <GuaranteeBanner side="SUPPLIER" inquiryId={inquiry.id} />
      <p className="rounded-md border border-accent bg-accent-soft px-4 py-3 text-sm">
        <strong>העסק מחכה שתיצרו איתו קשר.</strong> הוא אישר להעביר לכם את פרטי הקשר שלו: התקשרו או שלחו וואטסאפ
        עכשיו.
        {inquiry.lead && !inquiry.lead.billable && (
          <span className="text-muted"> פנייה זו לא נספרת לחיוב ({notBillableLabel(inquiry.lead.notBillableReason)}).</span>
        )}{" "}
        <Link href="/supplier/leads" className="text-accent-text underline">
          הפניות שלי והחיובים
        </Link>
      </p>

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

      {stage === "ACCEPTED" && (
        <div className="flex flex-col gap-2 rounded-lg border border-accent bg-accent-soft p-4 text-sm sm:flex-row sm:items-center sm:justify-between">
          <p>
            {hold && (
              <>
                <strong>הלקוח אישר את ההזמנה הראשונה באשראי ✓</strong> מסגרת של {shekels(hold.amountAgorot)} כולל מע״מ
                {holdNow === "active"
                  ? `, תפוסה עד ${hold.expiresAt?.toLocaleDateString("he-IL")}`
                  : ` · ${HOLD_STATE_LABEL[holdNow!]}`}
                . זו לא העברת כסף אליכם: את ההזמנה הלקוח משלם לכם כרגיל.{" "}
              </>
            )}
            {inquiry.firstOrderDeliveredAt
              ? `סימנתם שההזמנה הראשונה סופקה ב-${inquiry.firstOrderDeliveredAt.toLocaleDateString("he-IL")}. הלקוח נשאל אם עמדתם במה שהבטחתם.`
              : "אחרי שההזמנה הראשונה מגיעה ללקוח, סמנו את זה כאן."}
          </p>
          {!inquiry.firstOrderDeliveredAt && (
            <ConfirmForm
              needs="reply"
              action={confirmFirstOrder}
              fields={{ id: inquiry.id }}
              confirm={
                holdNow === "active"
                  ? "לאשר שההזמנה הראשונה סופקה? המסגרת של הלקוח תשתחרר."
                  : "לאשר שההזמנה הראשונה סופקה?"
              }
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
                הלקוח מעוניין ב-
                <strong>{deal.quantityPerOrder.toLocaleString("he-IL")}</strong> {deal.unitLabel} בכל הזמנה
                {deal.deliveriesPerMonth ? `, ${deal.deliveriesPerMonth} הזמנות בחודש` : ""}.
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
        <div className="rounded-lg border border-accent bg-surface p-4 text-sm">
          <p className="text-muted">איש קשר</p>
          {contact ? (
            <div className="flex flex-col gap-1.5">
              <p className="font-medium">{contact.name || customer.businessName}</p>
              {sent?.address && (
                <p className="text-muted">
                  {sent.address}, {sent.city}
                </p>
              )}
              {contact.phone && (
                <ContactLink
                  inquiryId={inquiry.id}
                  via="call"
                  href={`tel:${contact.phone}`}
                  className="rounded-md bg-accent px-3 py-1.5 text-center font-medium text-accent-ink"
                >
                  📞 {contact.phone}
                </ContactLink>
              )}
              {wa && (
                <ContactLink
                  inquiryId={inquiry.id}
                  via="whatsapp"
                  href={wa}
                  className="rounded-md border border-accent px-3 py-1.5 text-center text-accent-text"
                >
                  וואטסאפ
                </ContactLink>
              )}
              {contact.email && (
                <ContactLink
                  inquiryId={inquiry.id}
                  via="email"
                  href={`mailto:${contact.email}`}
                  className="block text-accent-text"
                >
                  {contact.email}
                </ContactLink>
              )}
            </div>
          ) : (
            <p>לא צוין</p>
          )}
        </div>
      </div>

      {isCustomerProfile(inquiry.customerProfile) && (
        <Card title="פרטי הלקוח">
          <dl className="grid gap-x-6 gap-y-1.5 text-sm sm:grid-cols-2">
            {profileRows(inquiry.customerProfile, "show").map(([label, value]) => (
              <div key={label} className="flex gap-2">
                <dt className="w-32 shrink-0 text-muted">{label}</dt>
                <dd className="min-w-0 break-words">{value}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-3 text-xs text-muted">
            כפי שהלקוח מסר בהרשמה ובסל, ביום הפנייה.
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

      <ReportButton
        targetId={customer.id}
        targetName={customer.businessName}
        about="CUSTOMER"
        path={`/supplier/inquiries/${inquiry.id}`}
      />
    </div>
  );
}
