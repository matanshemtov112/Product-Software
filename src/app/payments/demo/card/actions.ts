"use server";

import { redirect } from "next/navigation";
import { audit } from "@/lib/audit";
import { requireRole } from "@/lib/auth/current";
import { deniedMessage } from "@/lib/auth/permission-check";
import { attemptCharge, syncBillingStatus } from "@/lib/billing/charges";
import {
  billingActive,
  billingProvider,
  cardExpired,
} from "@/lib/billing/lead-billing";
import { demoTokenize } from "@/lib/billing/provider";
import { db } from "@/lib/db";
import { supplierForUser } from "@/lib/supplier/catalog";

/**
 * הדגמה בלבד: "חברת הסליקה" מקבלת את הכרטיס ומחזירה אסימון. נשמרים רק האסימון, 4 הספרות והתוקף;
 * מספר הכרטיס וה-CVV לא נשמרים בשום מקום.
 */
export async function saveDemoCard(
  _: { error?: string },
  form: FormData,
): Promise<{ error?: string }> {
  if (billingProvider() !== "demo") return { error: "חברת הסליקה לא מחוברת" };
  const session = await requireRole("SUPPLIER");
  const denied = await deniedMessage("manage", session.userId);
  if (denied) return { error: denied };
  const supplier = await supplierForUser(session.userId);

  const expiry = /^(\d{2})\s*\/\s*(\d{2})$/.exec(
    String(form.get("expiry") ?? "").trim(),
  );
  if (!expiry) return { error: "תוקף בפורמט MM/YY" };
  const expMonth = Number(expiry[1]);
  const expYear = 2000 + Number(expiry[2]);
  if (expMonth < 1 || expMonth > 12 || cardExpired({ expMonth, expYear }))
    return { error: "הכרטיס לא בתוקף" };
  if (!/^\d{3,4}$/.test(String(form.get("cvv") ?? "").trim()))
    return { error: "3 או 4 ספרות בגב הכרטיס" };

  const result = demoTokenize(String(form.get("cardNumber") ?? ""));
  if (!result.ok) return { error: result.reason };
  const data = {
    provider: "demo",
    token: result.token,
    last4: result.last4,
    brand: result.brand,
    expMonth,
    expYear,
    addedById: session.userId,
  };
  await db.supplierCard.upsert({
    where: { supplierId: supplier.id },
    create: { supplierId: supplier.id, ...data },
    update: data,
  });
  await audit({
    action: "billing.card_saved",
    targetType: "Supplier",
    targetId: supplier.id,
    details: { last4: result.last4 },
  });
  // כרטיס חדש: חיובים שנכשלו מנסים מיד שוב
  if (billingActive()) {
    const failed = await db.supplierCharge.findMany({
      where: { supplierId: supplier.id, status: "FAILED" },
      select: { id: true },
    });
    for (const c of failed) await attemptCharge(c.id);
  }
  await syncBillingStatus(supplier.id);
  redirect("/supplier/billing?card=1");
}
