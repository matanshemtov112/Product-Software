"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { audit } from "@/lib/audit";
import { requireRole } from "@/lib/auth/current";
import { requirePermission } from "@/lib/auth/permission-check";
import { syncBillingStatus } from "@/lib/billing/charges";
import { db } from "@/lib/db";
import { recordAcceptance } from "@/lib/legal/acceptance";
import { supplierForUser } from "@/lib/supplier/catalog";

/** מנהל הספק מאשר את נספח התשלום (נשמר עם גרסה, זמן, IP ודפדפן, כמו שאר המסמכים) */
export async function acceptPaymentAnnex(form: FormData) {
  const session = await requireRole("SUPPLIER");
  await requirePermission("manage", session.userId);
  if (form.get("accept") !== "on") redirect("/supplier/billing?error=annex");
  const supplier = await supplierForUser(session.userId);
  await recordAcceptance(
    { id: session.userId, customerId: null, supplierId: supplier.id },
    ["PAYMENT_ANNEX"],
    "gate",
  );
  await audit({
    action: "billing.annex_accepted",
    targetType: "Supplier",
    targetId: supplier.id,
  });
  await syncBillingStatus(supplier.id);
  revalidatePath("/supplier", "layout");
  redirect("/supplier/billing?annex=1");
}

/** הסרת הכרטיס (מנהל בלבד). בלי כרטיס, כשהחיוב פעיל, לא מקבלים פניות */
export async function removeBillingCard() {
  const session = await requireRole("SUPPLIER");
  await requirePermission("manage", session.userId);
  const supplier = await supplierForUser(session.userId);
  await db.supplierCard.deleteMany({ where: { supplierId: supplier.id } });
  await audit({
    action: "billing.card_removed",
    targetType: "Supplier",
    targetId: supplier.id,
  });
  await syncBillingStatus(supplier.id);
  revalidatePath("/supplier", "layout");
  redirect("/supplier/billing?removed=1");
}
