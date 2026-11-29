"use server";

import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/current";
import { HOME_BY_ROLE } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { israeliMobile } from "./format";
import { confirmPhoneCode, sendPhoneCode } from "./verify";

export interface PhoneFormState {
  error?: string;
  sent?: boolean;
  demoCode?: string;
}

/** שליחת קוד: למספר שהוזן בטופס, או למספר שכבר שמור בחשבון */
export async function requestPhoneCode(_: PhoneFormState, form: FormData): Promise<PhoneFormState> {
  const session = await getSession();
  if (!session) redirect("/login");
  const typed = String(form.get("phone") ?? "").trim();
  const saved = typed
    ? null
    : (await db.user.findUnique({ where: { id: session.userId }, select: { phone: true } }))?.phone;
  const phone = israeliMobile(typed || saved);
  if (!phone) return { error: "נא להזין מספר נייד ישראלי, למשל 052-1234567" };
  const result = await sendPhoneCode(session.userId, phone);
  if ("error" in result) return { error: result.error };
  return { sent: true, demoCode: result.demoCode };
}

export async function confirmPhone(_: PhoneFormState, form: FormData): Promise<PhoneFormState> {
  const session = await getSession();
  if (!session) redirect("/login");
  const result = await confirmPhoneCode(session.userId, String(form.get("code") ?? ""));
  if ("error" in result) return { error: result.error, sent: true };
  redirect(HOME_BY_ROLE[session.role]);
}
