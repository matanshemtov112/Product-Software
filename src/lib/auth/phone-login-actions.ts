"use server";

import { z } from "zod";
import { audit, clientIp } from "@/lib/audit";
import { db } from "@/lib/db";
import { displayMobile, israeliMobile, maskedMobile } from "@/lib/phone/format";
import { LIMITS, rateLimit } from "@/lib/rate-limit";
import { completeExternalLogin } from "./external-login";
import { endSupabaseSession, EXTERNAL_ERRORS, sendPhoneOtp, supabaseAuthConfig, verifyPhoneOtp } from "./supabase";

export interface PhoneLoginState {
  error?: string;
  /** הנייד שאליו נשלח קוד (+9725XXXXXXXX), ולתצוגה בצורה חלקית */
  phone?: string;
  masked?: string;
}

/** שלב 1: שולחים קוד רק אם יש חשבון עם הנייד הזה שכבר אומת. התשובה זהה בכל מקרה, כדי לא לגלות מי רשום */
export async function sendLoginCode(_: PhoneLoginState, form: FormData): Promise<PhoneLoginState> {
  const config = supabaseAuthConfig();
  if (!config?.phone) return { error: EXTERNAL_ERRORS.off };
  const phone = israeliMobile(String(form.get("phone") ?? ""));
  if (!phone) return { error: "נא להזין מספר נייד ישראלי, למשל 052-1234567" };
  const ip = (await clientIp()) ?? "unknown";
  if (
    !(await rateLimit.hit(`login-sms-ip:${ip}`, LIMITS.phoneCodesPerIp)) ||
    !(await rateLimit.hit(`login-sms:${phone}`, LIMITS.phoneCodesPerPhone))
  ) {
    await audit({ action: "login.blocked", actor: phone, details: { method: "sms" } });
    return { error: EXTERNAL_ERRORS.blocked };
  }
  const known = await db.user.count({ where: { phone: displayMobile(phone), phoneVerifiedAt: { not: null } } });
  // רק לנייד רשום ומאומת נשלחת הודעה (גם חוסך עלות SMS)
  if (known > 0 && !(await sendPhoneOtp(config, phone))) {
    return { error: "שליחת הקוד נכשלה. נסו שוב בעוד רגע." };
  }
  return { phone, masked: maskedMobile(phone) };
}

const verifySchema = z.object({
  phone: z.string(),
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "הקוד הוא 6 ספרות"),
});

/** שלב 2: בודקים את הקוד מול Supabase ונכנסים לחשבון שהנייד הזה אומת בו */
export async function verifyLoginCode(state: PhoneLoginState, form: FormData): Promise<PhoneLoginState> {
  const config = supabaseAuthConfig();
  if (!config?.phone) return { error: EXTERNAL_ERRORS.off };
  const parsed = verifySchema.safeParse(Object.fromEntries(form));
  const phone = israeliMobile(parsed.success ? parsed.data.phone : String(form.get("phone") ?? ""));
  if (!phone) return { error: EXTERNAL_ERRORS.failed };
  const keep = { phone, masked: maskedMobile(phone) };
  if (!parsed.success) return { ...keep, error: parsed.error.issues[0]?.message };
  const key = `login-sms-verify:${phone}`;
  if (!(await rateLimit.hit(key, LIMITS.loginFailures))) {
    await audit({ action: "login.blocked", actor: phone, details: { method: "sms" } });
    return { ...keep, error: EXTERNAL_ERRORS.blocked };
  }
  const identity = await verifyPhoneOtp(config, phone, parsed.data.code);
  if (!identity || identity.phone !== phone) {
    await audit({ action: "login.failed", actor: phone, details: { method: "sms" } });
    return { ...keep, error: "הקוד שגוי או שפג תוקפו" };
  }
  await endSupabaseSession(config, identity.accessToken);
  await rateLimit.reset(key);
  const error = await completeExternalLogin(identity, "sms");
  return { error: EXTERNAL_ERRORS[error] };
}
