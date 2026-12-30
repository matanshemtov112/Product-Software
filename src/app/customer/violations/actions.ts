"use server";

import { revalidatePath } from "next/cache";
import { audit } from "@/lib/audit";
import { requireRole } from "@/lib/auth/current";
import { requirePermission } from "@/lib/auth/permission-check";
import { violationProducts } from "@/lib/customer/violation-products";
import { mySuppliers } from "@/lib/customer/my-suppliers";
import { customerForUser } from "@/lib/customer/quotes";
import { db } from "@/lib/db";
import { notify } from "@/lib/notifications";
import {
  REPEAT_REPORT_DAYS,
  RESPONSE_DAYS,
  VIOLATION_WINDOW_DAYS,
  windowStart,
} from "@/lib/price-violations";
import { syncViolationStage } from "@/lib/price-violations-sync";
import { LIMITS, rateLimit } from "@/lib/rate-limit";
import { parseShekels } from "@/lib/supplier/pricing-rules";

export interface ViolationFormState {
  error?: string;
  sent?: boolean;
}

/** לקוח מדווח שספק גבה ממנו מחיר גבוה מהמחיר שהופיע במערכת או שסוכם */
export async function reportPriceViolation(
  _: ViolationFormState,
  form: FormData,
): Promise<ViolationFormState> {
  const session = await requireRole("CUSTOMER");
  await requirePermission("report", session.userId);
  const customer = await customerForUser(session.userId);
  const supplierId = String(form.get("supplierId") ?? "");

  // רק לקוח שעובד עם הספק, או שפנה אליו, יכול לדווח עליו
  const related =
    (await mySuppliers(customer.id)).some((s) => s.supplierId === supplierId) ||
    (await db.negotiationRequest.count({
      where: { customerId: customer.id, supplierId },
    })) > 0 ||
    (await db.matchRequest.count({
      where: { customerId: customer.id, supplierId },
    })) > 0;
  if (!related)
    return { error: "אפשר לדווח רק על ספק שאתם עובדים איתו או שפניתם אליו" };

  // כולל מוצרים שהספק העביר לארכיון בתקופת הדיווח
  const productId = String(form.get("productId") ?? "");
  const item = (await violationProducts(supplierId)).find(
    (p) => p.id === productId,
  );
  if (!item) return { error: "נא לבחור מוצר מהרשימה" };
  const shown = parseShekels(form.get("shownPrice"));
  const charged = parseShekels(form.get("chargedPrice"));
  if (shown === null)
    return { error: "נא לרשום את המחיר שהופיע במערכת או שסוכם" };
  if (charged === null) return { error: "נא לרשום את המחיר שנגבה בפועל" };
  if (charged <= shown)
    return { error: "המחיר שנגבה צריך להיות גבוה מהמחיר שהופיע במערכת" };
  const occurredOn = new Date(String(form.get("occurredOn") ?? ""));
  const now = new Date();
  if (
    Number.isNaN(occurredOn.getTime()) ||
    occurredOn > now ||
    occurredOn < windowStart(now)
  ) {
    return {
      error: `נא לבחור תאריך אספקה מ-${VIOLATION_WINDOW_DAYS} הימים האחרונים`,
    };
  }
  const repeat = await db.priceViolationReport.findFirst({
    where: {
      customerId: customer.id,
      supplierId,
      productId: item.id,
      createdAt: { gte: windowStart(now, REPEAT_REPORT_DAYS) },
    },
  });
  if (repeat)
    return {
      error: `כבר דיווחתם על המוצר הזה אצל הספק ב-${REPEAT_REPORT_DAYS} הימים האחרונים`,
    };
  if (!(await rateLimit.hit(`violation:${customer.id}`, LIMITS.reports))) {
    return { error: "שלחתם הרבה דיווחים היום. נסו שוב מחר." };
  }
  const text =
    String(form.get("text") ?? "")
      .trim()
      .slice(0, 500) || null;
  const report = await db.priceViolationReport.create({
    data: {
      supplierId,
      customerId: customer.id,
      productId: item.id,
      productName: item.name,
      unit: item.unitLabel,
      shownPriceAgorot: shown,
      chargedPriceAgorot: charged,
      occurredOn,
      text,
    },
  });
  await audit({
    action: "violation.reported",
    targetType: "supplier",
    targetId: supplierId,
    details: {
      reportId: report.id,
      product: item.name,
      shown,
      charged,
      supplierId,
    },
  });
  // הספק מקבל הודעה על כל דיווח, בלי שם העסק, ויכול להגיב תוך 7 ימים לפני שהדיווח נספר
  await notify([
    {
      supplierId,
      kind: "PRICE_VIOLATION",
      title: `התקבל דיווח על המחיר של ${item.name}`,
      body: `לקוח דיווח שנגבה ממנו מחיר גבוה מהמחיר שמופיע אצלכם במערכת. יש לכם ${RESPONSE_DAYS} ימים להגיב לפני שהדיווח נבדק.`,
      href: "/supplier/violations",
    },
  ]);
  await syncViolationStage(supplierId, now);
  revalidatePath("/admin", "layout");
  return { sent: true };
}
