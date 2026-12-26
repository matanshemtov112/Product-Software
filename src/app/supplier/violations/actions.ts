"use server";

import { revalidatePath } from "next/cache";
import { audit } from "@/lib/audit";
import { requireRole } from "@/lib/auth/current";
import { requirePermission } from "@/lib/auth/permission-check";
import { db } from "@/lib/db";
import { awaitingResponse } from "@/lib/price-violations";
import { supplierForUser } from "@/lib/supplier/catalog";

/** הספק מגיב לדיווח על הפרת מחיר, תוך 7 ימים ופעם אחת. התגובה מוצגת למנהל לפני ההכרעה */
export async function respondToViolation(form: FormData) {
  const session = await requireRole("SUPPLIER");
  await requirePermission("reply", session.userId);
  const supplier = await supplierForUser(session.userId);
  const id = String(form.get("reportId") ?? "");
  const text = String(form.get("response") ?? "")
    .trim()
    .slice(0, 1000);
  if (!text) return;
  const report = await db.priceViolationReport.findFirst({
    where: { id, supplierId: supplier.id },
  });
  if (!report || !awaitingResponse(report)) return;
  await db.priceViolationReport.update({
    where: { id },
    data: { supplierResponse: text, supplierRespondedAt: new Date() },
  });
  await audit({
    action: "violation.responded",
    targetType: "supplier",
    targetId: supplier.id,
    details: { reportId: id, product: report.productName },
  });
  revalidatePath("/supplier/violations");
  revalidatePath("/admin/violations");
}
