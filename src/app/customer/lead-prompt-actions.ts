"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth/current";
import { requirePermission } from "@/lib/auth/permission-check";
import { customerForUser } from "@/lib/customer/quotes";
import { confirmContact, declineLeadInvoice } from "@/lib/leads";

/** תשובה לשאלה "הספק יצר איתכם קשר?" מתוך החלון הקופץ */
export async function answerContactPrompt(form: FormData) {
  const session = await requireRole("CUSTOMER");
  const customer = await customerForUser(session.userId);
  const inquiryId = String(form.get("inquiryId") ?? "");
  // confirmContact בודק שהפנייה של העסק הזה
  await confirmContact(inquiryId, customer.id, form.get("contacted") === "yes");
  revalidatePath("/customer", "layout");
}

/** "לא הזמנו מהספק בסוף": לא מבקשים יותר חשבונית על הפנייה הזאת */
export async function declineInvoicePrompt(form: FormData) {
  const session = await requireRole("CUSTOMER");
  // כמו העלאת החשבונית: רק מי שמורשה לקנות (צופה לא רואה את הבקשה)
  await requirePermission("buy", session.userId);
  const customer = await customerForUser(session.userId);
  await declineLeadInvoice(String(form.get("inquiryId") ?? ""), customer.id);
  revalidatePath("/customer", "layout");
}
