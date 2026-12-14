"use server";

import { revalidatePath } from "next/cache";
import { audit } from "@/lib/audit";
import { requireRole } from "@/lib/auth/current";
import { requirePermission } from "@/lib/auth/permission-check";
import { customerForUser } from "@/lib/customer/quotes";
import { db } from "@/lib/db";
import { FEEDBACK_TAGS, starRatingsEnabled } from "@/lib/ratings/flags";

export interface FeedbackFormState {
  error?: string;
  sent?: boolean;
}

const ANSWERS = ["YES", "PARTIAL", "NO"] as const;

/**
 * "הספק עמד במה שהבטיח?" אחרי שהספק סימן שההזמנה הראשונה סופקה. תשובה אחת לכל פנייה.
 * ההערה (וכשהשלב השלישי דולק: כוכבים ותגיות) נשמרת רק לצוות הפלטפורמה.
 */
export async function sendOrderFeedback(
  _: FeedbackFormState,
  form: FormData,
): Promise<FeedbackFormState> {
  const session = await requireRole("CUSTOMER");
  await requirePermission("report", session.userId);
  const customer = await customerForUser(session.userId);
  const inquiryId = String(form.get("inquiryId") ?? "");
  const answer = ANSWERS.find((a) => a === form.get("answer"));
  if (!answer) return { error: "נא לבחור כן, חלקית או לא" };
  const inquiry = await db.negotiationRequest.findFirst({
    where: {
      id: inquiryId,
      customerId: customer.id,
      firstOrderDeliveredAt: { not: null },
    },
    select: { id: true, supplierId: true },
  });
  if (!inquiry)
    return { error: "אפשר לענות רק אחרי שהספק סימן שההזמנה הראשונה סופקה" };

  const note =
    String(form.get("note") ?? "")
      .trim()
      .slice(0, 500) || null;
  const stars = starRatingsEnabled() ? Number(form.get("stars")) : NaN;
  const tags = starRatingsEnabled()
    ? form
        .getAll("tags")
        .map(String)
        .filter((t): t is (typeof FEEDBACK_TAGS)[number] =>
          (FEEDBACK_TAGS as readonly string[]).includes(t),
        )
    : [];

  // createMany + skipDuplicates: שליחה כפולה לא נכשלת ולא משנה את התשובה הראשונה
  const { count } = await db.orderFeedback.createMany({
    data: {
      inquiryId: inquiry.id,
      customerId: customer.id,
      supplierId: inquiry.supplierId,
      answer,
      note,
      stars: Number.isInteger(stars) && stars >= 1 && stars <= 5 ? stars : null,
      tags,
    },
    skipDuplicates: true,
  });
  if (count) {
    await audit({
      action: "order_feedback.sent",
      targetType: "inquiry",
      targetId: inquiry.id,
      details: { answer },
    });
  }
  revalidatePath(`/customer/inquiries/${inquiry.id}`);
  return { sent: true };
}
