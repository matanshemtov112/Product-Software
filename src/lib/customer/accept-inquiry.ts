import type { NegotiationRequest } from "@prisma/client";
import { audit } from "@/lib/audit";
import { db } from "@/lib/db";
import { notify } from "@/lib/notifications";
import { shekels } from "@/lib/format";
import { isCustomerProfile } from "@/lib/inquiries";
import { GUARANTEE_DAYS, guaranteeInquiry } from "@/lib/guarantees";

/**
 * קבלת הצעה של ספק: הפנייה נסגרת כ"התקבלה", המחירים בהצעה מובטחים והספק מקבל התראה.
 * פרטי הקשר כבר אצל הספק מרגע שליחת הפנייה. כשאושרה מסגרת אשראי (רק כשהיא מופעלת), ההתראה מציינת אותה.
 */
export async function acceptInquiry(
  inquiry: Pick<NegotiationRequest, "id" | "supplierId">,
  businessName: string,
  hold?: { amountAgorot: number } | null,
): Promise<boolean> {
  // עדכון מותנה: רק פנייה שעוד לא הוכרעה. שתי לחיצות במקביל (או שני חלונות תשלום) לא מקבלות פעמיים
  const { count } = await db.negotiationRequest.updateMany({
    where: { id: inquiry.id, outcome: null },
    data: { outcome: "ACCEPTED", outcomeAt: new Date(), outcomeNote: null, status: "CLOSED" },
  });
  if (count === 0) return false;
  // המחירים בהצעה מחייבים את הספק מול הלקוח הזה מעכשיו, בכל ההזמנות בתקופת ההבטחה
  await guaranteeInquiry(inquiry.id);
  await notify([
    {
      supplierId: inquiry.supplierId,
      kind: "OFFER_DECIDED",
      title: `${businessName} קיבלו את ההצעה שלכם`,
      body: hold
        ? `הלקוח אישר את ההזמנה הראשונה עם מסגרת אשראי של ${shekels(hold.amountAgorot)}. המחירים בהצעה מובטחים ללקוח ${GUARANTEE_DAYS} יום.`
        : `המחירים בהצעה מובטחים ללקוח ${GUARANTEE_DAYS} יום, בכל ההזמנות. פרטי הקשר שלו מופיעים בפנייה.`,
      href: `/supplier/inquiries/${inquiry.id}`,
      dedupeKey: `offer-decided:inquiry:${inquiry.id}`,
    },
  ]);
  await audit({ action: "offer.accepted", targetType: "inquiry", targetId: inquiry.id });
  return true;
}

/** מספר האספקות בחודש של הלקוח, לחישוב ההזמנה הראשונה */
export async function deliveriesFor(basketId: string | null, customerProfile: unknown): Promise<number> {
  if (basketId) {
    const basket = await db.basket.findUnique({ where: { id: basketId }, select: { deliveriesPerMonth: true } });
    if (basket) return basket.deliveriesPerMonth;
  }
  return isCustomerProfile(customerProfile) ? customerProfile.deliveriesPerMonth : 4;
}
