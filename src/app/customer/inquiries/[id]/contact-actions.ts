"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth/current";
import { customerForUser } from "@/lib/customer/quotes";
import { db } from "@/lib/db";
import { confirmContact } from "@/lib/leads";

/** תשובת העסק לשאלה "הספק יצר איתכם קשר?" */
export async function answerContact(form: FormData) {
  const session = await requireRole("CUSTOMER");
  const customer = await customerForUser(session.userId);
  const id = String(form.get("id") ?? "");
  const inquiry = await db.negotiationRequest.findFirst({
    where: { id, customerId: customer.id },
    select: { id: true },
  });
  if (!inquiry) redirect("/customer/inquiries");
  await confirmContact(inquiry.id, customer.id, form.get("contacted") === "yes");
  revalidatePath(`/customer/inquiries/${id}`);
  redirect(`/customer/inquiries/${id}?answered=1`);
}
