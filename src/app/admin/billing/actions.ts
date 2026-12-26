"use server";

import { revalidatePath } from "next/cache";
import { audit } from "@/lib/audit";
import { adminAction } from "@/lib/auth/admin";
import { attemptCharge, syncBillingStatus } from "@/lib/billing/charges";
import { db } from "@/lib/db";

/** אדמין: ניסיון חיוב עכשיו, סימון כשולם (תשלום שהתקבל בדרך אחרת), או ויתור על החיוב */
export async function adminCharge(form: FormData) {
  await adminAction();
  const id = String(form.get("id") ?? "");
  const op = String(form.get("op") ?? "");
  const charge = await db.supplierCharge.findUnique({ where: { id } });
  if (!charge) return;
  if (op === "retry") await attemptCharge(id);
  else if (op === "paid" || op === "waive") {
    if (charge.status === "PAID" || charge.status === "WAIVED") return;
    const note =
      String(form.get("note") ?? "")
        .trim()
        .slice(0, 200) || null;
    await db.supplierCharge.update({
      where: { id },
      data:
        op === "paid"
          ? {
              status: "PAID",
              paidAt: new Date(),
              note: note ?? "שולם בדרך אחרת",
            }
          : { status: "WAIVED", note },
    });
    await syncBillingStatus(charge.supplierId);
  } else return;
  await audit({
    action: `billing.charge_${op}`,
    targetType: "SupplierCharge",
    targetId: id,
  });
  revalidatePath("/admin/billing");
}

/** אדמין: שינוי סוף תקופת החינם של ספק (ריק = בלי תקופת חינם) */
export async function setFreeUntil(form: FormData) {
  await adminAction();
  const supplierId = String(form.get("supplierId") ?? "");
  const raw = String(form.get("freeUntil") ?? "").trim();
  // סוף היום שנבחר, בשעון ישראל
  const freeUntil = /^\d{4}-\d{2}-\d{2}$/.test(raw)
    ? new Date(`${raw}T23:59:59+02:00`)
    : null;
  if (raw && (!freeUntil || Number.isNaN(freeUntil.getTime()))) return;
  const supplier = await db.supplier.findUnique({
    where: { id: supplierId },
    select: { freeUntil: true },
  });
  if (!supplier) return;
  await db.supplier.update({ where: { id: supplierId }, data: { freeUntil } });
  await audit({
    action: "billing.free_until",
    targetType: "supplier",
    targetId: supplierId,
    details: {
      from: supplier.freeUntil?.toISOString() ?? null,
      to: freeUntil?.toISOString() ?? null,
    },
  });
  revalidatePath("/admin/billing");
}
