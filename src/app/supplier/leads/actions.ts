"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth/current";
import { deniedMessage } from "@/lib/auth/permission-check";
import { audit } from "@/lib/audit";
import { db } from "@/lib/db";
import { disputeLead, isDisputeReason } from "@/lib/leads";
import { supplierForUser } from "@/lib/supplier/catalog";

export interface LeadFormState {
  error?: string;
  saved?: boolean;
}

/** תקרת פניות בחודש ושווי סל מינימלי לפנייה. רק מנהל */
export async function saveLeadLimits(_: LeadFormState, form: FormData): Promise<LeadFormState> {
  const session = await requireRole("SUPPLIER");
  const denied = await deniedMessage("manage", session.userId);
  if (denied) return { error: denied };
  const supplier = await supplierForUser(session.userId);

  const capRaw = String(form.get("cap") ?? "").trim();
  const minRaw = String(form.get("minValue") ?? "").replace(/[₪,\s]/g, "");
  let cap: number | null = null;
  if (capRaw) {
    cap = Number(capRaw);
    if (!Number.isInteger(cap) || cap < 0 || cap > 10_000) return { error: "מספר הפניות בחודש צריך להיות מספר שלם" };
  }
  let minValue: number | null = null;
  if (minRaw) {
    const n = Number(minRaw);
    if (!Number.isFinite(n) || n < 0 || n > 10_000_000) return { error: "שווי הסל המינימלי לא תקין" };
    minValue = n > 0 ? Math.round(n * 100) : null;
  }
  await db.supplier.update({
    where: { id: supplier.id },
    data: { leadMonthlyCap: cap, leadMinValueAgorot: minValue },
  });
  await audit({
    action: "supplier.lead_limits",
    targetType: "supplier",
    targetId: supplier.id,
    details: { cap, minValueAgorot: minValue },
  });
  revalidatePath("/supplier/leads");
  return { saved: true };
}

/** ערעור על פנייה בתוך 7 ימים (מספר שגוי, לא עסק אמיתי...). צוות הפלטפורמה מחליט */
export async function disputeLeadAction(_: LeadFormState, form: FormData): Promise<LeadFormState> {
  const session = await requireRole("SUPPLIER");
  const denied = await deniedMessage("reply", session.userId);
  if (denied) return { error: denied };
  const supplier = await supplierForUser(session.userId);
  const leadId = String(form.get("leadId") ?? "");
  const reason = form.get("reason");
  const note = String(form.get("note") ?? "").trim();
  if (!isDisputeReason(reason)) return { error: "נא לבחור סיבה" };
  if (reason === "OTHER" && !note) return { error: "נא לפרט את הסיבה" };
  const error = await disputeLead(leadId, supplier.id, reason, note);
  if (error) return { error };
  await audit({
    action: "lead.dispute",
    targetType: "lead",
    targetId: leadId,
    details: { reason, note },
  });
  revalidatePath("/supplier/leads");
  return { saved: true };
}
