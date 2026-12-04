import { serverSecret } from "@/lib/auth/server-secret";
import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { db } from "@/lib/db";
import { audit, clientIp } from "@/lib/audit";
import { checkCustomerIdentity, normalPhone } from "@/lib/customer/identity";
import { LIMITS, rateLimit } from "@/lib/rate-limit";
import { displayMobile } from "./format";
import { sendSms, smsProvider } from "./sms";

/**
 * אימות טלפון בקוד SMS: קוד בן 6 ספרות, תקף 10 דקות, עד 5 ניסיונות, שליחה חוזרת אחרי דקה.
 * טלפון מאומת של ספק לא יכול לשמש חשבון עסק (ולהפך): כך ספק לא יכול לפתוח חשבון עסק כדי לראות מחירי מתחרים.
 */
export const CODE_MINUTES = 10;
export const MAX_ATTEMPTS = 5;
export const RESEND_SECONDS = 60;

const hashCode = (userId: string, code: string) =>
  createHmac("sha256", serverSecret())
    .update(`${userId}:${code}`)
    .digest("hex");

type Side = "supplier" | "customer" | null;
const sideOf = (u: {
  supplierId: string | null;
  customerId: string | null;
}): Side => (u.supplierId ? "supplier" : u.customerId ? "customer" : null);

/** משתמש אחר שהטלפון הזה כבר מאומת אצלו, מהצד השני (ספק מול עסק) */
async function crossSideOwner(userId: string, side: Side, phone: string) {
  if (!side) return null;
  const others = await db.user.findMany({
    where: {
      id: { not: userId },
      phoneVerifiedAt: { not: null },
      phone: { not: null },
    },
    select: {
      id: true,
      email: true,
      phone: true,
      supplierId: true,
      customerId: true,
    },
  });
  const local = normalPhone(phone);
  return (
    others.find(
      (o) => normalPhone(o.phone) === local && sideOf(o) && sideOf(o) !== side,
    ) ?? null
  );
}

export const PHONE_CONFLICT_MESSAGE =
  "המספר הזה כבר מאומת בחשבון מסוג אחר במערכת. אם לדעתכם זו טעות, פנו לצוות הפלטפורמה.";

export type SendResult = { error: string } | { sent: true; demoCode?: string };

/** שליחת קוד לטלפון (הטלפון הקיים בחשבון, או מספר חדש שהמשתמש הזין) */
export async function sendPhoneCode(
  userId: string,
  phone: string,
): Promise<SendResult> {
  const user = await db.user.findUnique({
    where: { id: userId },
    select: { id: true, name: true, supplierId: true, customerId: true },
  });
  if (!user) return { error: "החשבון לא נמצא" };
  const last = await db.phoneCode.findFirst({
    where: { userId },
    orderBy: { createdAt: "desc" },
  });
  if (last && Date.now() - last.createdAt.getTime() < RESEND_SECONDS * 1000) {
    return { error: "שלחנו קוד ממש עכשיו. אפשר לבקש קוד חדש בעוד דקה." };
  }
  const ip = await clientIp();
  const allowed =
    (await rateLimit.hit(`phone-code:${userId}`, LIMITS.phoneCodes)) &&
    (await rateLimit.hit(
      `phone-code-to:${phone}`,
      LIMITS.phoneCodesPerPhone,
    )) &&
    (!ip ||
      (await rateLimit.hit(`phone-code-ip:${ip}`, LIMITS.phoneCodesPerIp)));
  if (!allowed)
    return { error: "ביקשתם הרבה קודים בזמן קצר. נסו שוב מאוחר יותר." };
  // ספק שמנסה לאמת חשבון עסק עם הטלפון המאומת שלו (או להפך): לא שולחים בכלל
  const conflict = await crossSideOwner(userId, sideOf(user), phone);
  if (conflict) {
    await audit({
      action: "phone.conflict",
      userId,
      actor: user.name,
      details: { phone: displayMobile(phone), otherAccount: conflict.email },
    });
    return { error: PHONE_CONFLICT_MESSAGE };
  }
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  const demo = smsProvider() === "demo";
  const sent = await sendSms(
    phone,
    `קוד האימות שלכם: ${code}. הוא תקף ${CODE_MINUTES} דקות. אל תמסרו אותו לאף אחד.`,
  );
  if (!sent.ok) return { error: sent.error };
  await db.phoneCode.updateMany({
    where: { userId, usedAt: null },
    data: { usedAt: new Date() },
  });
  await db.phoneCode.create({
    data: {
      userId,
      phone,
      codeHash: hashCode(userId, code),
      expiresAt: new Date(Date.now() + CODE_MINUTES * 60_000),
      demoCode: demo ? code : null,
    },
  });
  return demo ? { sent: true, demoCode: code } : { sent: true };
}

/** בדיקת הקוד; בהצלחה הטלפון נשמר בחשבון כמאומת */
export async function confirmPhoneCode(
  userId: string,
  code: string,
): Promise<{ error: string } | { verified: true }> {
  const clean = code.replace(/\D/g, "");
  const pending = await db.phoneCode.findFirst({
    where: { userId, usedAt: null },
    orderBy: { createdAt: "desc" },
  });
  if (!pending || pending.expiresAt < new Date())
    return { error: "הקוד פג. בקשו קוד חדש." };
  if (pending.attempts >= MAX_ATTEMPTS)
    return { error: "יותר מדי ניסיונות. בקשו קוד חדש." };
  // ספירת הניסיון לפני הבדיקה, בעדכון מותנה, כדי שניסיונות במקביל לא יעקפו את המגבלה
  const counted = await db.phoneCode.updateMany({
    where: { id: pending.id, attempts: { lt: MAX_ATTEMPTS }, usedAt: null },
    data: { attempts: { increment: 1 } },
  });
  if (counted.count === 0) return { error: "יותר מדי ניסיונות. בקשו קוד חדש." };
  const expected = Buffer.from(pending.codeHash, "hex");
  const actual = Buffer.from(hashCode(userId, clean), "hex");
  if (clean.length !== 6 || !timingSafeEqual(expected, actual)) {
    const left = MAX_ATTEMPTS - pending.attempts - 1;
    return {
      error:
        left > 0
          ? `הקוד לא נכון. נשארו ${left} ניסיונות.`
          : "הקוד לא נכון. בקשו קוד חדש.",
    };
  }
  const user = await db.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      phone: true,
      phoneVerifiedAt: true,
      supplierId: true,
      customerId: true,
    },
  });
  if (!user) return { error: "החשבון לא נמצא" };
  // בדיקה חוזרת: אולי מישהו אימת את המספר מהצד השני מאז שנשלח הקוד
  const conflict = await crossSideOwner(userId, sideOf(user), pending.phone);
  if (conflict) {
    await audit({
      action: "phone.conflict",
      userId,
      actor: user.name,
      details: {
        phone: displayMobile(pending.phone),
        otherAccount: conflict.email,
      },
    });
    return { error: PHONE_CONFLICT_MESSAGE };
  }
  const phone = displayMobile(pending.phone);
  const changed =
    !!user.phone && normalPhone(user.phone) !== normalPhone(phone);
  await db.$transaction([
    db.phoneCode.update({
      where: { id: pending.id },
      data: { usedAt: new Date() },
    }),
    db.user.update({
      where: { id: userId },
      data: { phone, phoneVerifiedAt: new Date() },
    }),
  ]);
  await audit({
    action:
      changed && user.phoneVerifiedAt ? "phone.changed" : "phone.verified",
    userId,
    actor: user.name,
    details: { phone, ...(changed ? { previous: user.phone } : {}) },
  });
  // עסק עם טלפון של ספק (טלפון החברה או וואטסאפ): מסמנים לבדיקה, כמו בהרשמה
  if (sideOf(user) === "customer" && user.customerId) {
    const identity = await checkCustomerIdentity({
      companyNumber: null,
      phone,
    });
    if (identity.suspect) {
      await db.customer.updateMany({
        where: { id: user.customerId, suspectAt: null },
        data: { suspectReason: identity.suspect.reason, suspectAt: new Date() },
      });
      await audit({
        action: "register.suspect",
        userId,
        actor: user.name,
        targetType: "customer",
        details: { reason: identity.suspect.reason },
      });
    }
  }
  return { verified: true };
}

/** הקוד הפעיל במצב הדגמה (להצגה במסך), אם יש */
export async function activeDemoCode(userId: string) {
  if (smsProvider() !== "demo") return null;
  const pending = await db.phoneCode.findFirst({
    where: { userId, usedAt: null, expiresAt: { gt: new Date() } },
    orderBy: { createdAt: "desc" },
    select: { demoCode: true, phone: true },
  });
  return pending?.demoCode ? pending : null;
}
