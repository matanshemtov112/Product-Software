"use server";

import { after } from "next/server";
import { checkCustomerRegistrySafe } from "@/lib/customer/business-verification";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { pendingGuestCheck } from "@/lib/guest/claim";
import { z } from "zod";
import { VOLUME_RANGES } from "@/lib/customer/volume";
import { audit, clientIp } from "@/lib/audit";
import { BOT_MESSAGE, botReason } from "@/lib/bot/guard";
import { db } from "@/lib/db";
import { isUniqueViolation } from "@/lib/db-errors";
import { isValidIsraeliNumber } from "@/lib/business-number";
import { checkCustomerIdentity, phoneVerifiedOn, VERIFIED_PHONE_MESSAGE } from "@/lib/customer/identity";
import { displayMobile, israeliMobile } from "@/lib/phone/format";
import { phoneVerificationEnabled } from "@/lib/phone/sms";
import { sendPhoneCode } from "@/lib/phone/verify";
import { LIMITS, rateLimit } from "@/lib/rate-limit";
import { getSession, revocationKey } from "./current";
import { dummyHash, hashPassword, verifyPassword } from "./password";
import { beginMfa, clearMfaCookie, clearSessionCookie, startSession } from "./start-session";
import { HOME_BY_ROLE, type Role, revokeUntil, SESSION_COOKIE, verifySession } from "./session";
import { MFA_COOKIE } from "./two-factor";
import { recordAcceptance } from "@/lib/legal/acceptance";
import { setMarketingConsent } from "@/lib/notify/consent";

/** אחרי הרשמה: שומרים את האישור לתנאים (גרסה, זמן, IP, דפדפן), והסכמה לפרסומת רק אם סומנה */
async function recordRegisterConsent(
  user: { id: string; customerId: string | null; supplierId: string | null },
  side: "customer" | "supplier",
  marketing: boolean,
) {
  await recordAcceptance(
    user,
    side === "supplier"
      ? ["SUPPLIER_TERMS", "PRIVACY", "AUTHORITY"]
      : ["TERMS", "PRIVACY", "CONTACT_SHARING", "AUTHORITY"],
    "register",
  );
  if (marketing) await setMarketingConsent(user.id, true, "register");
}

export interface FormState {
  error?: string;
}

const loginSchema = z.object({
  kind: z.enum(["customer", "supplier"]),
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1),
});

export async function login(_: FormState, form: FormData): Promise<FormState> {
  const parsed = loginSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "נא למלא אימייל וסיסמה" };
  const { email } = parsed.data;
  // הגבלה לפי אימייל (לא תלויה בכתובת, שאפשר לזייף) ובנוסף לפי כתובת.
  // הניסיון נספר לפני בדיקת הסיסמה, כך שגם ניסיונות רבים באותו רגע נעצרים במגבלה; כניסה מוצלחת מאפסת
  // המגבלה לאימייל היא לכל כתובת בנפרד, כדי שאי אפשר יהיה לנעול לקוח מחוץ לחשבון מבחוץ;
  // מגבלה גבוהה יותר לאימייל מכל הכתובות יחד עוצרת ניחוש מהרבה מחשבים
  const ip = (await clientIp()) ?? "unknown";
  const key = `login:${email}:${ip}`;
  const emailKey = `login-email:${email}`;
  const ipKey = `login-ip:${ip}`;
  if (
    (await rateLimit.blocked(ipKey, LIMITS.loginPerIp)) ||
    (await rateLimit.blocked(emailKey, LIMITS.loginPerEmail)) ||
    !(await rateLimit.hit(key, LIMITS.loginFailures))
  ) {
    await audit({ action: "login.blocked", actor: email });
    return {
      error: `יותר מדי ניסיונות. נסו שוב בעוד ${Math.max(1, await rateLimit.retryMinutes(key, LIMITS.loginFailures))} דקות.`,
    };
  }
  const user = await db.user.findUnique({ where: { email } });
  // גם כשאין משתמש כזה בודקים סיסמה (מול גיבוב קבוע), כדי שזמן התשובה לא יגלה אילו אימיילים רשומים
  const passwordOk = await verifyPassword(parsed.data.password, user?.passwordHash ?? (await dummyHash()));
  if (!user || !passwordOk) {
    await rateLimit.hit(ipKey, LIMITS.loginPerIp);
    await rateLimit.hit(emailKey, LIMITS.loginPerEmail);
    await audit({ action: "login.failed", actor: email, userId: user?.id });
    return { error: "אימייל או סיסמה שגויים" };
  }
  await rateLimit.reset(key);
  // חשבון מסעדה נכנס רק מ"אני עסק" וחשבון ספק רק מ"אני ספק".
  // ספק שפתח חשבון קנייה יכול להיכנס משני הצדדים, ונכנס לצד שבחר
  const side = await loginSide(user, parsed.data.kind);
  if ("error" in side) {
    await audit({ action: "login.wrong_side", userId: user.id, actor: user.name, details: { kind: parsed.data.kind } });
    return { error: side.error };
  }
  if (side.switchTo) {
    await db.user.update({ where: { id: user.id }, data: { role: side.switchTo.role, customerId: side.switchTo.customerId } });
    user.role = side.switchTo.role;
    user.customerId = side.switchTo.customerId;
  }
  // עם אימות דו-שלבי: הסיסמה נכונה, אבל ההתחברות נוצרת רק אחרי הקוד מאפליקציית האימות
  if (user.totpEnabledAt) await beginMfa(user);
  await startSession(user);
  await audit({ action: "login.success", userId: user.id, actor: user.name });
  // עסק שבדק חשבונית לפני הכניסה ממשיך ישר את הבדיקה, הפעם עם שמות הספקים
  if (user.role === "CUSTOMER" && (await pendingGuestCheck())) redirect("/try/claim");
  redirect(HOME_BY_ROLE[user.role]);
}

const WRONG_SIDE_MESSAGE = {
  customer: "החשבון הזה רשום כספק. כדי להיכנס, בחרו למעלה \"אני ספק\".",
  supplier: "החשבון הזה רשום כמסעדה / עסק. כדי להיכנס, בחרו למעלה \"אני עסק\".",
} as const;

/** בודק שהחשבון שייך לצד שנבחר בטופס הכניסה (מנהל מערכת נכנס מכל צד) */
async function loginSide(
  user: { id: string; role: Role; supplierId: string | null },
  kind: "customer" | "supplier",
): Promise<{ error: string } | { switchTo?: { role: "CUSTOMER" | "SUPPLIER"; customerId: string | null } }> {
  if (user.role === "ADMIN") return {};
  const wanted = kind === "supplier" ? "SUPPLIER" : "CUSTOMER";
  if (user.role === wanted) return {};
  // ספק עם חשבון קנייה (מסחר בין ספקים): אותו משתמש קיים בשני הצדדים
  if (user.supplierId) {
    const supplier = await db.supplier.findUnique({
      where: { id: user.supplierId },
      select: { buyingAccount: { select: { id: true } } },
    });
    const account = supplier?.buyingAccount;
    if (account) return { switchTo: { role: wanted, customerId: account.id } };
  }
  return { error: WRONG_SIDE_MESSAGE[kind] };
}

export async function logout() {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  const session = token ? await verifySession(token) : null;
  // העוגייה עצמה מבוטלת, כך שמי שהעתיק אותה לא יוכל להמשיך בה אחרי היציאה. שאר המכשירים נשארים מחוברים
  if (token && session) {
    const now = new Date();
    await db.revokedSession.deleteMany({ where: { expiresAt: { lt: now } } });
    const key = revocationKey(session, token);
    await db.revokedSession.upsert({
      where: { tokenHash: key },
      create: { tokenHash: key, expiresAt: revokeUntil(session) },
      update: {},
    });
    await audit({ action: "logout", userId: session.userId, actor: session.name });
  }
  clearSessionCookie(store);
  if (store.get(MFA_COOKIE)) clearMfaCookie(store);
  redirect("/");
}

const accountFields = {
  name: z.string().trim().min(2, "שם קצר מדי").max(80, "השם ארוך מדי"),
  email: z.string().trim().toLowerCase().email("אימייל לא תקין"),
  password: z.string().min(8, "סיסמה של 8 תווים לפחות"),
  // נייד ישראלי, נשמר בפורמט 052-1234567; מאומת בקוד SMS אחרי ההרשמה
  phone: z
    .string()
    .trim()
    .refine((v) => israeliMobile(v) !== null, "נא להזין מספר נייד ישראלי, למשל 052-1234567")
    .transform((v) => displayMobile(israeliMobile(v)!)),
  // תיבות סימון: תנאים ופרטיות חובה, הצהרת הרשאה חובה (הנרשם הוא מנהל העסק), פרסומת רשות
  // (שדה חסר = לא סומן; בלי optional, כדי שהבדיקה תרוץ גם כשהשדה לא נשלח בכלל)
  acceptTerms: z.literal("on", { error: "כדי להירשם צריך לאשר את התנאים ואת מדיניות הפרטיות" }),
  authority: z.literal("on", { error: "כדי להירשם צריך לאשר שאתם מוסמכים לפעול בשם העסק" }),
  marketing: z.string().optional(),
};

/** ח.פ. או עוסק מורשה: 9 ספרות עם ספרת ביקורת תקינה */
const businessNumber = (label: string) =>
  z
    .string()
    .trim()
    .transform((v) => v.replace(/[\s-]/g, ""))
    .pipe(
      z
        .string()
        .regex(/^\d{9}$/, `${label} צריך להיות 9 ספרות`)
        .refine(isValidIsraeliNumber, `${label} לא תקין. בדקו שהקלדתם נכון`),
    );

const customerSchema = z.object({
  ...accountFields,
  kind: z.literal("customer"),
  contactSharing: z.literal("on", { error: "כדי להירשם צריך לאשר שהפרטים יועברו לספק כשתשלחו אליו פנייה" }),
  businessName: z.string().trim().min(2, "נא למלא שם עסק").max(80, "שם העסק ארוך מדי (עד 80 תווים)"),
  companyNumber: businessNumber("ח.פ. או מספר עוסק"),
  businessType: z.string().trim().min(2, "נא לבחור סוג עסק"),
  city: z.string().trim().min(2, "נא למלא עיר").max(60, "שם העיר ארוך מדי"),
  address: z.string().trim().max(120, "הכתובת ארוכה מדי").optional(),
  totalVolume: z.string().optional(),
  regionId: z.string().min(1, "נא לבחור אזור"),
  preference: z.enum(["PRICE", "BALANCED", "SERVICE"]),
});

const supplierSchema = z.object({
  ...accountFields,
  kind: z.literal("supplier"),
  companyName: z.string().trim().min(2, "נא למלא שם חברה").max(80, "שם החברה ארוך מדי (עד 80 תווים)"),
  companyNumber: businessNumber("ח.פ."),
});

/** היקף הרכש הכולל שנבחר בהרשמה, כשדות לשמירה */
function totalVolumeFields(key: string | undefined) {
  const range = VOLUME_RANGES.find((r) => r.key === key);
  return {
    totalVolumeMinAgorot: range ? range.min * 100 : null,
    totalVolumeMaxAgorot: range?.max ? range.max * 100 : null,
  };
}

/** יצירת חשבון: אם אותו אימייל או ח.פ. נרשם באותו רגע במקום אחר, מחזירים הודעה במקום שגיאת שרת */
async function createAccount<T>(create: () => Promise<T>): Promise<T | { error: string }> {
  try {
    return await create();
  } catch (e) {
    if (isUniqueViolation(e, "email")) return { error: "כבר קיים חשבון עם האימייל הזה" };
    if (isUniqueViolation(e, "companyNumber")) return { error: "ספק עם ח.פ. הזה כבר רשום" };
    throw e;
  }
}

/** קוד אימות ראשון נשלח מיד בהרשמה; אם השליחה נכשלה, אפשר לבקש שוב במסך האימות */
async function sendFirstPhoneCode(userId: string, phone: string) {
  if (!phoneVerificationEnabled()) return;
  const mobile = israeliMobile(phone);
  if (mobile) await sendPhoneCode(userId, mobile).catch((e) => console.error("phone code failed", e));
}

const registerSchema = z.discriminatedUnion("kind", [customerSchema, supplierSchema]);

export async function register(_: FormState, form: FormData): Promise<FormState> {
  const parsed = registerSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "פרטים חסרים" };
  const data = parsed.data;
  const ip = await clientIp();
  const bot = await botReason(form, { minSeconds: 3, ip });
  if (bot) {
    await audit({ action: "bot.blocked", targetType: "Form", details: { form: "register", reason: bot, ip } });
    return { error: BOT_MESSAGE };
  }
  // נספרות רק הרשמות שהצליחו, כך שטעות הקלדה או אימייל קיים לא חוסמים משתמש אמיתי לשעה
  const registerKey = `register:${ip}`;
  if (await rateLimit.blocked(registerKey, LIMITS.register)) {
    return { error: "יותר מדי הרשמות מהכתובת הזו. נסו שוב מאוחר יותר." };
  }

  if (await db.user.findUnique({ where: { email: data.email } })) {
    return { error: "כבר קיים חשבון עם האימייל הזה" };
  }
  const passwordHash = await hashPassword(data.password);
  const account = { name: data.name, email: data.email, phone: data.phone || null, passwordHash };

  if (data.kind === "customer") {
    // ספק שנרשם כעסק כדי לראות את מחירי המתחרים: ח.פ. של ספק נחסם, טלפון או דומיין של ספק מסומנים לבדיקה
    const identity = await checkCustomerIdentity({
      companyNumber: data.companyNumber,
      phone: data.phone,
      email: data.email,
    });
    if (identity.block) {
      await audit({
        action: "register.blocked_supplier",
        actor: data.email,
        details: { companyNumber: data.companyNumber },
      });
      return { error: identity.block };
    }
    const user = await createAccount(() =>
      db.user.create({
        data: {
          ...account,
          role: "CUSTOMER",
          isManager: true,
          teamRole: "MANAGER",
          customer: {
            create: {
              businessName: data.businessName,
              companyNumber: data.companyNumber,
              suspectReason: identity.suspect?.reason ?? null,
              suspectAt: identity.suspect ? new Date() : null,
              businessType: data.businessType,
              city: data.city,
              address: data.address || null,
              ...totalVolumeFields(data.totalVolume),
              regionId: data.regionId,
              preference: data.preference,
            },
          },
        },
      }),
    );
    if ("error" in user) return user;
    await rateLimit.hit(registerKey, LIMITS.register);
    await recordRegisterConsent(user, "customer", data.marketing === "on");
    await startSession(user);
    await sendFirstPhoneCode(user.id, data.phone);
    // חברה בע״מ נבדקת ברשם החברות ברקע; עוסק מורשה מעלה תעודה בפרטי העסק
    const customerId = user.customerId;
    if (customerId) after(() => checkCustomerRegistrySafe(customerId));
    await audit({
      action: "register",
      userId: user.id,
      actor: user.name,
      targetType: "customer",
      details: { email: user.email, companyNumber: data.companyNumber },
    });
    if (identity.suspect) {
      await audit({
        action: "register.suspect",
        userId: user.id,
        actor: user.name,
        targetType: "customer",
        details: { email: user.email, business: data.businessName, reason: identity.suspect.reason },
      });
    }
    if (await pendingGuestCheck()) redirect("/try/claim");
    redirect(HOME_BY_ROLE.CUSTOMER);
  }

  if (await phoneVerifiedOn("customer", data.phone)) return { error: VERIFIED_PHONE_MESSAGE };
  if (await db.supplier.findUnique({ where: { companyNumber: data.companyNumber } })) {
    return { error: "ספק עם ח.פ. הזה כבר רשום" };
  }
  const user = await createAccount(() =>
    db.user.create({
      data: {
        ...account,
        role: "SUPPLIER",
        isManager: true,
        teamRole: "MANAGER",
        supplier: {
          create: {
            companyName: data.companyName,
            companyNumber: data.companyNumber,
            contactEmail: data.email,
            contactPhone: data.phone || null,
          },
        },
      },
    }),
  );
  if ("error" in user) return user;
  await rateLimit.hit(registerKey, LIMITS.register);
  await recordRegisterConsent(user, "supplier", data.marketing === "on");
  // עסק שכבר רשום עם אותו ח.פ.: מסמנים אותו לבדיקה (ייתכן שהספק פתח קודם חשבון עסק)
  const sameNumber = await db.customer.findMany({
    where: { companyNumber: data.companyNumber, ownerSupplierId: null },
    select: { id: true, businessName: true },
  });
  if (sameNumber.length > 0) {
    const reason = `אותו ח.פ. כמו הספק ${data.companyName}`;
    await db.customer.updateMany({
      where: { id: { in: sameNumber.map((c) => c.id) } },
      data: { suspectReason: reason, suspectAt: new Date() },
    });
    await audit({
      action: "register.suspect",
      userId: user.id,
      actor: user.name,
      targetType: "customer",
      details: { business: sameNumber.map((c) => c.businessName).join(", "), reason },
    });
  }
  await startSession(user);
  await sendFirstPhoneCode(user.id, data.phone);
  await audit({
    action: "register",
    userId: user.id,
    actor: user.name,
    targetType: "supplier",
    details: { email: user.email, companyNumber: data.companyNumber },
  });
  redirect(HOME_BY_ROLE.SUPPLIER);
}

const buyingSchema = z.object({
  businessType: z.string().trim().min(2, "נא לבחור סוג עסק").max(40),
  city: z.string().trim().min(2, "נא למלא עיר").max(60),
  address: z.string().trim().max(120, "הכתובת ארוכה מדי").optional(),
  regionId: z.string().min(1, "נא לבחור אזור"),
});

/**
 * מסחר בין ספקים: מנהל הספק פותח חשבון קנייה, כדי לקנות מספקים אחרים כמו כל עסק (למשל מפעל שקונה קמח).
 * שם העסק בחשבון הקנייה הוא שם הספק, והמשתמש עובר אליו מיד.
 */
export async function openBuyingAccount(_: FormState, form: FormData): Promise<FormState> {
  const session = await getSession();
  if (!session || session.role !== "SUPPLIER") redirect("/login");
  const user = await db.user.findUnique({
    where: { id: session.userId },
    include: { supplier: { include: { buyingAccount: { select: { id: true } } } } },
  });
  if (!user?.supplier || user.role !== "SUPPLIER") redirect("/login");
  if (user.teamRole !== "MANAGER") return { error: "רק מנהל יכול לפתוח חשבון קנייה" };
  const parsed = buyingSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "פרטים חסרים" };
  if (!(await db.region.findUnique({ where: { id: parsed.data.regionId } }))) return { error: "נא לבחור אזור" };
  const supplier = user.supplier;
  const account =
    supplier.buyingAccount ??
    (await db.customer.create({
      data: {
        businessName: supplier.companyName,
        businessType: parsed.data.businessType,
        city: parsed.data.city,
        address: parsed.data.address || null,
        regionId: parsed.data.regionId,
        // לא מסעדה: מדלגים על בחירת סוג המסעדה (רשימה סטנדרטית של "אחר")
        cuisine: "אחר",
        ownerSupplierId: supplier.id,
      },
      select: { id: true },
    }));
  await audit({
    action: "buying.opened",
    userId: user.id,
    actor: user.name,
    targetType: "customer",
    targetId: account.id,
  });
  return enterSide(user.id, user.name, "CUSTOMER", account.id);
}

/** מעבר בין צד המכירה (ספק) לצד הקנייה (חשבון הקנייה של אותו ספק) */
export async function switchSide() {
  const session = await getSession();
  if (!session) redirect("/login");
  const user = await db.user.findUnique({
    where: { id: session.userId },
    include: { supplier: { select: { buyingAccount: { select: { id: true } } } } },
  });
  if (!user?.supplierId || user.role === "ADMIN") redirect("/login");
  if (user.role === "SUPPLIER") {
    const account = user.supplier?.buyingAccount;
    if (!account) redirect("/supplier/buying");
    await enterSide(user.id, user.name, "CUSTOMER", account.id);
  }
  await enterSide(user.id, user.name, "SUPPLIER", user.customerId);
}

async function enterSide(
  userId: string,
  name: string,
  role: "CUSTOMER" | "SUPPLIER",
  customerId: string | null,
): Promise<never> {
  const user = await db.user.update({ where: { id: userId }, data: { role, customerId } });
  await startSession(user);
  await audit({ action: "side.switched", userId, actor: name, details: { to: role } });
  redirect(HOME_BY_ROLE[role]);
}
