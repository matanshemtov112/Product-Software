import Link from "next/link";
import { requireRole } from "@/lib/auth/current";
import { customerProfile, inquiryVerification } from "@/lib/customer/profile";
import { customerDeals } from "@/lib/customer/deals";
import { customerForUser } from "@/lib/customer/quotes";
import { CONSENT_TEXT, recordLeadEvent } from "@/lib/leads";
import { DealInquiryFormClient } from "../../inquiries/deal-inquiry-form";

/**
 * חלון הפנייה בעקבות מבצע: פרטי הקשר ממולאים מראש מפרטי העסק, תיבת הסכמה, ובדיקה שהעסק מאומת.
 * רכיב שרת שטוען את הפרטים בעצמו, כדי שהדף רק יעביר את פרטי המבצע.
 */
export async function DealInquiryForm({
  offerId,
  unitLabel,
  suggestedQuantity,
  deliveries,
  defaultMessage,
}: {
  offerId: string;
  unitLabel: string;
  suggestedQuantity: string;
  deliveries: number;
  defaultMessage: string;
}) {
  const session = await requireRole("CUSTOMER");
  const customer = await customerForUser(session.userId);
  const verification = await inquiryVerification(customer, session.userId);
  if (!verification.ok) {
    return (
      <p role="alert" className="text-sm">
        {verification.reason}{" "}
        <Link href={verification.href} className="text-accent-text">
          {verification.linkText}
        </Link>
      </p>
    );
  }
  const deal = (await customerDeals(customer.id)).find((d) => d.offerId === offerId);
  if (deal) {
    await recordLeadEvent({
      kind: "FORM_OPENED",
      supplierId: deal.supplierId,
      customerId: customer.id,
      via: "deal",
    });
  }
  const profile = await customerProfile(customer.id, {
    name: "",
    deliveriesPerMonth: deliveries,
    monthlyVolumeMinAgorot: null,
    items: [],
  });
  return (
    <DealInquiryFormClient
      offerId={offerId}
      unitLabel={unitLabel}
      suggestedQuantity={suggestedQuantity}
      deliveries={deliveries}
      defaultMessage={defaultMessage}
      businessName={customer.businessName}
      contact={{
        address: profile.address ?? "",
        contactName: profile.contactName ?? "",
        phone: profile.phone ?? "",
      }}
      consentText={CONSENT_TEXT}
    />
  );
}
