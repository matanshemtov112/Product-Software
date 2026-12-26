"use server";
import { detectDocType, MAX_DOC_BYTES } from "@/lib/verification";
import { limitMessage, overLimit } from "@/lib/rate-limit-guard";
import { after } from "next/server";
import { checkCustomerRegistrySafe } from "@/lib/customer/business-verification";
import { PACK_UNIT_LABEL, parseQuantityUnit, toBaseQuantity, type QuantityUnitKey } from "@/lib/customer/quantity-unit";
import { pageStale, SEND_WINDOW_HOURS } from "@/lib/quote-validity";

import { closeUnanswered } from "@/lib/inquiry-deadlines";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { withLock } from "@/lib/locks";
import { quoteChanges, seenQuote } from "@/lib/quote-changes";
import { requireRole } from "@/lib/auth/current";
import { requirePermission } from "@/lib/auth/permission-check";
import { checkSnapshot } from "@/lib/customer/checks";
import {
  BASKET_LIMIT_MESSAGE,
  basketInquirySuppliers,
  basketLimitReached,
  customerProfile,
  inquiryVerification,
} from "@/lib/customer/profile";
import { CONSENT_VERSION, createLead, leadGate, recordLeadEvent } from "@/lib/leads";
import { analyzeBasket, customerForUser, getBasket } from "@/lib/customer/quotes";
import { CUISINES } from "@/lib/customer/templates";
import { VOLUME_RANGES } from "@/lib/customer/volume";
import { isKosherLevel } from "@/lib/kosher";
import { isValidIsraeliNumber } from "@/lib/business-number";
import { checkCustomerIdentity } from "@/lib/customer/identity";
import { notify } from "@/lib/notifications";
import { shekels } from "@/lib/format";
import { db } from "@/lib/db";
import { servingSupplierIds } from "@/lib/coverage";
import { parseLocation } from "@/lib/location";
import { audit } from "@/lib/audit";
import { BLOCKED_MESSAGE, blockOf } from "@/lib/supplier-blocks";
import { LIMITS, rateLimit } from "@/lib/rate-limit";
import { isManager } from "@/lib/auth/team";
import { OPEN_INQUIRY } from "@/lib/inquiries";
import { parseShekels } from "@/lib/supplier/pricing-rules";
import { customerDeals, type DealInquirySnapshot } from "@/lib/customer/deals";
import { lastValidDay, shortDate } from "@/lib/price-status";

export interface FormState {
  error?: string;
}

async function currentCustomer() {
  const session = await requireRole("CUSTOMER");
  await requirePermission("buy", session.userId);
  return customerForUser(session.userId);
}

/** חלון הפנייה בדף הסל נפתח לספק: נספר במשפך שלו (בלי לשנות דבר אחר) */
export async function inquiryWindowOpened(basketId: string, supplierId: string): Promise<void> {
  const customer = await currentCustomer();
  const basket = await db.basket.findFirst({ where: { id: basketId, customerId: customer.id }, select: { id: true } });
  if (!basket || typeof supplierId !== "string" || !supplierId) return;
  // רק ספק שמגיע לעסק, כדי שלא אפשר יהיה לנפח את המשפך של ספק אחר
  if (!(await servingSupplierIds(customer)).includes(supplierId)) return;
  await recordLeadEvent({ kind: "FORM_OPENED", supplierId, customerId: customer.id, basketId: basket.id });
}

/** הגדרה ראשונה: סוג המסעדה */
export async function saveCuisine(_: FormState, form: FormData): Promise<FormState> {
  const customer = await currentCustomer();
  await requirePermission("manage");
  const cuisine = String(form.get("cuisine") ?? "");
  if (!(CUISINES as readonly string[]).includes(cuisine)) return { error: "נא לבחור את סוג המסעדה" };
  await db.customer.update({ where: { id: customer.id }, data: { cuisine } });
  revalidatePath("/customer", "layout");
  redirect(String(form.get("next") ?? "") === "new" ? "/customer/baskets/new" : "/customer");
}

const businessSchema = z.object({
  city: z.string().trim().min(2, "נא למלא עיר").max(60),
  address: z.string().trim().max(120, "הכתובת ארוכה מדי"),
  totalVolume: z.string(),
});

/** עדכון פרטי העסק: עיר, כתובת והיקף רכש כולל */
export async function saveBusinessDetails(_: FormState, form: FormData): Promise<FormState & { saved?: boolean }> {
  const session = await requireRole("CUSTOMER");
  const customer = await customerForUser(session.userId);
  if (!(await isManager(session.userId))) return { error: "רק מנהל יכול לשנות את פרטי העסק" };
  const parsed = businessSchema.safeParse({
    city: form.get("city") ?? "",
    address: form.get("address") ?? "",
    totalVolume: form.get("totalVolume") ?? "",
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "פרטים חסרים" };
  const range = VOLUME_RANGES.find((r) => r.key === parsed.data.totalVolume);
  await db.customer.update({
    where: { id: customer.id },
    data: {
      city: parsed.data.city,
      // עיר חדשה: המיקום על המפה יאותר מחדש בפעם הבאה שבודקים אילו ספקים מגיעים לעסק
      ...(parsed.data.city !== customer.city ? { lat: null, lng: null, locationPinned: false } : {}),
      address: parsed.data.address || null,
      totalVolumeMinAgorot: range ? range.min * 100 : null,
      totalVolumeMaxAgorot: range?.max ? range.max * 100 : null,
    },
  });
  await audit({ action: "business.updated", targetType: "customer", targetId: customer.id, details: parsed.data });
  revalidatePath("/customer", "layout");
  return { saved: true };
}

/** מיקום מדויק של העסק על המפה: ספקים מוצגים לפי האזורים שהם סימנו סביב הנקודה הזו */
export async function saveBusinessLocation(_: FormState, form: FormData): Promise<FormState & { saved?: boolean }> {
  const session = await requireRole("CUSTOMER");
  const customer = await customerForUser(session.userId);
  if (!(await isManager(session.userId))) return { error: "רק מנהל יכול לשנות את מיקום העסק" };
  const location = parseLocation(form);
  if ("error" in location) return { error: location.error };
  await db.customer.update({
    where: { id: customer.id },
    data: { ...location.point, locationPinned: true },
  });
  await audit({ action: "business.location", targetType: "customer", targetId: customer.id });
  revalidatePath("/customer", "layout");
  return { saved: true };
}

/** השלמת ח.פ. לעסק ותיק שנרשם לפני שזה היה חובה. אחרי שנשמר, שינוי רק דרך צוות הפלטפורמה */
export async function saveCompanyNumber(_: FormState, form: FormData): Promise<FormState & { saved?: boolean }> {
  const session = await requireRole("CUSTOMER");
  const customer = await customerForUser(session.userId);
  if (!(await isManager(session.userId))) return { error: "רק מנהל יכול לשנות את פרטי העסק" };
  if (customer.companyNumber) return { error: "הח.פ. כבר שמור. לשינוי פנו לצוות הפלטפורמה" };
  const value = String(form.get("companyNumber") ?? "").replace(/[\s-]/g, "");
  if (!/^\d{9}$/.test(value)) return { error: "ח.פ. או מספר עוסק צריך להיות 9 ספרות" };
  if (!isValidIsraeliNumber(value)) return { error: "ח.פ. או מספר עוסק לא תקין. בדקו שהקלדתם נכון" };
  const identity = await checkCustomerIdentity({ companyNumber: value });
  if (identity.block) {
    await audit({
      action: "register.blocked_supplier",
      details: { companyNumber: value, customer: customer.businessName },
    });
    return { error: identity.block };
  }
  await db.customer.updateMany({ where: { id: customer.id, companyNumber: null }, data: { companyNumber: value } });
  await audit({
    action: "business.number_added",
    targetType: "customer",
    targetId: customer.id,
    details: { companyNumber: value },
  });
  // חברה בע״מ: בדיקה ברשם החברות אחרי התשובה, בלי לעכב
  after(() => checkCustomerRegistrySafe(customer.id));
  revalidatePath("/customer", "layout");
  return { saved: true };
}

/** הכשרות שהעסק דורש: קובעת אילו מוצרים וספקים מוצגים בהשוואות */
export async function saveKosherRequired(_: FormState, form: FormData): Promise<FormState & { saved?: boolean }> {
  const session = await requireRole("CUSTOMER");
  const customer = await customerForUser(session.userId);
  if (!(await isManager(session.userId))) return { error: "רק מנהל יכול לשנות את דרישת הכשרות" };
  const level = form.get("kosherRequired");
  if (!isKosherLevel(level)) return { error: "נא לבחור דרישת כשרות" };
  await db.customer.update({ where: { id: customer.id }, data: { kosherRequired: level } });
  await audit({
    action: "business.kosher",
    targetType: "customer",
    targetId: customer.id,
    details: { from: customer.kosherRequired, to: level },
  });
  revalidatePath("/customer", "layout");
  return { saved: true };
}

const basketSchema = z.object({
  basketId: z.string().optional(),
  name: z.string().trim().min(2, "נא לתת שם לסל").max(60),
  deliveriesPerMonth: z.coerce.number().int().min(1, "לפחות אספקה אחת בחודש").max(31),
  source: z.enum(["MANUAL", "CURRENT_SUPPLIER", "TEMPLATE", "INVOICE"]),
  currentSupplierId: z.string().optional(),
  currentSupplierName: z.string().trim().max(80).optional(),
});

/** יצירה או עדכון של סל: המוצרים, הכמות החודשית והמחיר שהלקוח משלם היום (לא חובה) */
export async function saveBasket(_: FormState, form: FormData): Promise<FormState> {
  const customer = await currentCustomer();
  const parsed = basketSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "פרטים חסרים" };
  const data = parsed.data;

  const productIds = [...new Set(form.getAll("productId").map(String))];
  const products = await db.product.findMany({ where: { id: { in: productIds } }, select: { id: true, name: true } });
  const items: {
    productId: string;
    monthlyQuantity: number;
    currentUnitPriceAgorot: number | null;
    preferredBrand: string | null;
    quantityUnit: QuantityUnitKey;
    unitsPerPack: number | null;
  }[] = [];
  for (const p of products) {
    const typed = Number(form.get(`quantity_${p.id}`));
    if (!Number.isFinite(typed) || typed <= 0) return { error: `נא למלא כמות חודשית ל"${p.name}"` };
    // כמות בקרטונים או במשטחים מומרת ליחידות בסיס לפי הגודל שהלקוח הזין
    const quantityUnit = parseQuantityUnit(form.get(`qunit_${p.id}`));
    const perPackRaw = Number(form.get(`perpack_${p.id}`));
    const unitsPerPack = quantityUnit === "BASE" ? null : perPackRaw;
    const quantity = toBaseQuantity(typed, quantityUnit, unitsPerPack);
    if (quantity === null)
      return {
        error: `נא למלא כמה יחידות יש ב${PACK_UNIT_LABEL[quantityUnit as Exclude<QuantityUnitKey, "BASE">]} של "${p.name}"`,
      };
    const price = parseShekels(form.get(`price_${p.id}`));
    // מותג שהלקוח רוצה דווקא; ריק = כל מותג
    const brand =
      String(form.get(`brand_${p.id}`) ?? "")
        .trim()
        .slice(0, 60) || null;
    items.push({
      productId: p.id,
      monthlyQuantity: quantity,
      currentUnitPriceAgorot: price,
      preferredBrand: brand,
      quantityUnit,
      unitsPerPack,
    });
  }
  if (items.length === 0) return { error: "נא לבחור לפחות מוצר אחד" };

  // ספק נוכחי: נבחר מהקטלוג שלו, או נכתב בשם; אם השם הוא של ספק רשום מקשרים אליו כדי להשוות גם מול המחירון שלו
  const typedName = data.currentSupplierName || null;
  const currentSupplier =
    data.source === "CURRENT_SUPPLIER" && data.currentSupplierId
      ? await db.supplier.findFirst({ where: { id: data.currentSupplierId, status: "APPROVED" } })
      : typedName
        ? await db.supplier.findFirst({
            where: { companyName: { equals: typedName, mode: "insensitive" }, status: "APPROVED" },
          })
        : null;
  const currentSupplierId = currentSupplier?.id ?? null;
  const volume = VOLUME_RANGES.find((r) => r.key === form.get("volume"));
  const fields = {
    name: data.name,
    monthlyVolumeMinAgorot: volume ? volume.min * 100 : null,
    monthlyVolumeMaxAgorot: volume?.max ? volume.max * 100 : null,
    deliveriesPerMonth: data.deliveriesPerMonth,
    source: data.source,
    currentSupplierId,
    currentSupplierName: currentSupplier?.companyName ?? typedName,
  };

  let basketId = data.basketId;
  if (basketId) {
    if (!(await getBasket(customer.id, basketId))) return { error: "הסל לא נמצא" };
    // נעילה על הסל: שתי שמירות במקביל (שתי לשוניות) רצות אחת אחרי השנייה ולא משכפלות את המוצרים
    const id = basketId;
    await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Basket" WHERE id = ${id} FOR UPDATE`;
      await tx.basketItem.deleteMany({ where: { basketId: id } });
      await tx.basket.update({ where: { id }, data: { ...fields, items: { create: items } } });
    });
  } else {
    basketId = (await db.basket.create({ data: { ...fields, customerId: customer.id, items: { create: items } } })).id;
  }
  revalidatePath("/customer", "layout");
  redirect(`/customer/baskets/${basketId}`);
}

/**
 * שמירת הסל לבדיקה חודשית, או עדכון הבדיקה: המחירים של היום נשמרים
 * כדי שבכניסה הבאה נראה מה השתנה אצל כל ספק.
 */
export async function recordCheck(form: FormData) {
  const customer = await currentCustomer();
  const basket = await getBasket(customer.id, String(form.get("basketId") ?? ""));
  if (!basket) redirect("/customer");
  const analysis = await analyzeBasket(basket.id);
  const best = analysis.result.lowestCost;
  await db.$transaction([
    db.optimizationRun.create({
      data: {
        basketId: basket.id,
        preference: customer.preference,
        result: JSON.parse(JSON.stringify(checkSnapshot(analysis))),
        bestCostAgorot: best?.totalAgorot ?? 0,
        savingsAgorot: analysis.result.monthlySavingsAgorot,
      },
    }),
    db.basket.update({ where: { id: basket.id }, data: { savedAt: basket.savedAt ?? new Date() } }),
  ]);
  revalidatePath("/customer", "layout");
  redirect(`/customer/baskets/${basket.id}?checked=${basket.savedAt ? "update" : "saved"}`);
}

export async function deleteBasket(form: FormData) {
  const customer = await currentCustomer();
  await db.basket.deleteMany({ where: { id: String(form.get("basketId") ?? ""), customerId: customer.id } });
  await audit({ action: "basket.deleted", targetType: "basket", targetId: String(form.get("basketId") ?? "") });
  revalidatePath("/customer", "layout");
  redirect("/customer");
}

/** פרטי הקשר שהעסק מאשר בחלון הפנייה; נשלחים לספק מיד */
const contactSchema = z.object({
  address: z.string().trim().min(3, "נא למלא את כתובת העסק").max(120, "הכתובת ארוכה מדי"),
  contactName: z.string().trim().min(2, "נא למלא שם של איש קשר").max(60, "השם ארוך מדי"),
  phone: z
    .string()
    .trim()
    .refine((v) => /^(\+972|0)\d{8,9}$/.test(v.replace(/[\s-]/g, "")), "נא למלא מספר טלפון תקין"),
});

/** הערות לספק: לא חובה. בלי הערות נשלח משפט פתיחה קצר */
const notesSchema = z.string().trim().max(1000, "ההערות ארוכות מדי (עד 1,000 תווים)");
const DEFAULT_NOTE = "שלום, נשמח שתיצרו איתנו קשר.";

const inquirySchema = contactSchema.extend({
  basketId: z.string().min(1),
  supplierId: z.string().min(1),
  message: notesSchema,
});

/** בדיקות משותפות לפני כל פנייה: הסכמה להעברת הפרטים (מההרשמה) ועסק מאומת */
async function inquiryPreconditions(customer: { companyNumber: string | null }): Promise<string | null> {
  const session = await requireRole("CUSTOMER");
  // ההסכמה להעברת הפרטים ניתנה פעם אחת בהרשמה (או במסך האישור); השליחה עצמה היא ההסכמה לפנייה הזאת
  const consented = await db.termsAcceptance.findFirst({
    where: { userId: session.userId, document: "CONTACT_SHARING", version: CONSENT_VERSION },
    select: { id: true },
  });
  if (!consented) return "כדי לשלוח פנייה צריך קודם לאשר שהפרטים שלכם יועברו לספק. היכנסו מחדש לאתר ואשרו.";
  const verified = await inquiryVerification(customer, session.userId);
  return verified.ok ? null : verified.reason;
}

/**
 * פנייה לספק עם ההצעה שהלקוח קיבל. ההצעה והפער מחושבים מחדש כאן, ולא נלקחים מהטופס,
 * כדי שהספק יקבל את המספרים שהמערכת באמת הציגה.
 */
export interface InquiryFormState extends FormState {
  /** מה השתנה מאז שהלקוח פתח את הדף; הלקוח רואה ושולח שוב כדי לאשר */
  changes?: string[];
  /** ההצעה העדכנית, להשוואה בשליחה הבאה */
  seen?: string;
  /** מתי המחירים נבדקו לאחרונה (אלפיות שנייה), לבדיקת 12 השעות */
  loadedAt?: number;
}

export async function sendInquiry(_: InquiryFormState, form: FormData): Promise<InquiryFormState> {
  const customer = await currentCustomer();
  const parsed = inquirySchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "פרטים חסרים" };
  const { basketId, supplierId, address, contactName, phone } = parsed.data;
  const message = parsed.data.message || DEFAULT_NOTE;
  // המחירים שהלקוח משלם היום נשלחים לספק רק אם הלקוח סימן שהוא רוצה לשתף אותם
  const sharePaid = form.get("sharePaid") === "on";
  const blocked = await inquiryPreconditions(customer);
  if (blocked) return { error: blocked };

  const basket = await getBasket(customer.id, basketId);
  if (!basket) return { error: "הסל לא נמצא" };
  if (basketLimitReached(await basketInquirySuppliers(basket.id), supplierId)) return { error: BASKET_LIMIT_MESSAGE };
  const row = (await analyzeBasket(basket.id)).rows.find((r) => r.supplierId === supplierId);
  if (!row) return { error: "הספק הזה לא מציע כרגע מוצרים מהסל שלך" };

  // הספק שינה מחיר מאז שהלקוח פתח את הדף: לא שולחים בשקט מחיר שהלקוח לא ראה
  const current = { lines: row.snapshot.lines, total: row.snapshot.totalAgorot };
  const changes = quoteChanges(form.get("seen")?.toString(), current);
  // דף שנפתח לפני יותר מ-12 שעות: מחשבים מחדש ומבקשים אישור, גם אם המחירים לא השתנו
  const stale = form.has("loadedAt") && pageStale(Number(form.get("loadedAt")));
  if (changes.length || stale) {
    return {
      error: stale
        ? `עברו יותר מ-${SEND_WINDOW_HOURS} שעות מאז שפתחתם את הדף, אז בדקנו את המחירים מחדש. ${changes.length ? "אלה השינויים:" : "המחירים לא השתנו."} שלחו שוב כדי לאשר.`
        : "המחירים של הספק השתנו מאז שפתחתם את הדף. בדקו את השינויים ואת ההודעה, ושלחו שוב כדי לאשר.",
      changes: changes.length ? changes : undefined,
      seen: seenQuote(current.lines, current.total),
      loadedAt: Date.now(),
    };
  }

  // הספק מקבל עכשיו פניות בשווי הזה? (תקרה חודשית, שווי סל מינימלי)
  const gate = await leadGate(supplierId, row.snapshot.totalAgorot);
  if (!gate.ok) return { error: gate.reason };

  // המכסה היומית נספרת רק לשליחה אמיתית, לא לשגיאה או לאזהרת שינוי מחיר
  if (!(await rateLimit.hit(`inquiry:${customer.id}`, LIMITS.inquiries))) {
    return { error: "שלחתם הרבה פניות היום. נסו שוב מחר." };
  }
  // פרטי הקשר כפי שהעסק אישר בחלון הפנייה: נשלחים לספק מיד
  const profile = JSON.parse(
    JSON.stringify(await customerProfile(customer.id, basket, { address, contactName, phone })),
  );
  // נעילה לפי לקוח וספק: שתי שליחות באותו רגע לא יוצרות שתי פניות פתוחות
  // פנייה קודמת שהספק לא ענה עליה תוך 3 ימים נסגרת, כדי שאפשר יהיה לשלוח חדשה
  if ((await blockOf(customer.id, supplierId)) === "BLOCK") return { error: BLOCKED_MESSAGE };
  await closeUnanswered({ customerId: customer.id, supplierId });
  const inquiry = await withLock(`inquiry:${customer.id}:${supplierId}`, async (tx) => {
    const open = await tx.negotiationRequest.findFirst({
      where: { customerId: customer.id, supplierId, status: { in: OPEN_INQUIRY } },
    });
    if (open) return null;
    return tx.negotiationRequest.create({
      data: {
        customerId: customer.id,
        supplierId,
        gapAgorot: row.quote.gapAgorot,
        totalAgorot: row.snapshot.totalAgorot,
        quote: JSON.parse(
          JSON.stringify(
            sharePaid
              ? row.snapshot
              : { ...row.snapshot, lines: row.snapshot.lines.map((l) => ({ ...l, customerPaidAgorot: null })) },
          ),
        ),
        customerProfile: profile,
        message,
        basketId: basket.id,
      },
    });
  });
  if (!inquiry) return { error: "כבר שלחת פנייה לספק הזה והיא ממתינה לתשובה" };
  await createLead(inquiry.id, {
    valueAgorot: row.snapshot.totalAgorot,
    consentAt: new Date(),
    consentVersion: CONSENT_VERSION,
  });
  await notify([
    {
      supplierId,
      kind: "NEW_INQUIRY",
      title: `פנייה חדשה מלקוח חדש: ${customer.businessName}`,
      body: `סל בשווי ${shekels(row.snapshot.totalAgorot)} בחודש. פרטי הקשר של הלקוח בפנייה; צרו איתו קשר.`,
      href: `/supplier/inquiries/${inquiry.id}`,
    },
  ]);
  await audit({ action: "inquiry.sent", targetType: "inquiry", targetId: inquiry.id, details: { supplierId } });
  revalidatePath("/customer", "layout");
  redirect(`/customer/inquiries/${inquiry.id}?sent=1`);
}

const dealInquirySchema = contactSchema.extend({
  offerId: z.string().min(1),
  quantity: z.union([z.literal(""), z.coerce.number().positive("הכמות צריכה להיות חיובית")]).optional(),
  deliveries: z.coerce.number().int().min(1).max(31).default(4),
  message: notesSchema,
});

/** פנייה לספק בעקבות מבצע שהלקוח ראה בדף המבצעים */
export async function sendDealInquiry(_: FormState, form: FormData): Promise<FormState> {
  const customer = await currentCustomer();
  const parsed = dealInquirySchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "פרטים חסרים" };
  const { offerId, quantity, deliveries, address, contactName, phone } = parsed.data;
  const message = parsed.data.message || DEFAULT_NOTE;
  const blocked = await inquiryPreconditions(customer);
  if (blocked) return { error: blocked };
  const deal = (await customerDeals(customer.id)).find((d) => d.offerId === offerId);
  if (!deal) return { error: "המבצע כבר לא בתוקף" };
  // שווי הפנייה: מחיר המבצע (או הרגיל) כפול הכמות בהזמנה וההזמנות בחודש; בלי כמות, 0
  const unitAgorot = deal.promotion?.priceAgorot ?? deal.regularAgorot ?? 0;
  const valueAgorot = typeof quantity === "number" ? Math.round(unitAgorot * quantity * deliveries) : 0;
  const gate = await leadGate(deal.supplierId, valueAgorot);
  if (!gate.ok) return { error: gate.reason };
  if (!(await rateLimit.hit(`inquiry:${customer.id}`, LIMITS.inquiries))) {
    return { error: "שלחתם הרבה פניות היום. נסו שוב מחר." };
  }

  const dealText = [
    deal.promotion &&
      `מבצע: ${shekels(deal.promotion.priceAgorot, 2)} ל${deal.unitLabel}${deal.promotion.validTo ? ` עד ${shortDate(lastValidDay(deal.promotion.validTo))}` : ""}`,
    deal.quantityDeal?.label,
  ]
    .filter(Boolean)
    .join(" · ");
  const snapshot: DealInquirySnapshot = {
    productName: deal.productName,
    unitLabel: deal.unitLabel,
    pack: deal.pack,
    dealText,
    regularAgorot: deal.regularAgorot,
    quantityPerOrder: typeof quantity === "number" ? quantity : null,
    deliveriesPerMonth: deliveries,
    offerId,
  };
  const profile = JSON.parse(
    JSON.stringify(
      await customerProfile(
        customer.id,
        {
          name: `מבצע: ${deal.productName}`,
          deliveriesPerMonth: deliveries,
          monthlyVolumeMinAgorot: null,
          items: [],
        },
        { address, contactName, phone },
      ),
    ),
  );
  // נעילה לפי לקוח וספק: שתי שליחות באותו רגע לא יוצרות שתי פניות פתוחות
  if ((await blockOf(customer.id, deal.supplierId)) === "BLOCK") return { error: BLOCKED_MESSAGE };
  await closeUnanswered({ customerId: customer.id, supplierId: deal.supplierId });
  const inquiry = await withLock(`inquiry:${customer.id}:${deal.supplierId}`, async (tx) => {
    const open = await tx.negotiationRequest.findFirst({
      where: { customerId: customer.id, supplierId: deal.supplierId, status: { in: OPEN_INQUIRY } },
    });
    if (open) return null;
    return tx.negotiationRequest.create({
      data: {
        customerId: customer.id,
        supplierId: deal.supplierId,
        gapAgorot: 0,
        deal: JSON.parse(JSON.stringify(snapshot)),
        customerProfile: profile,
        message,
      },
    });
  });
  if (!inquiry) return { error: "כבר שלחת פנייה לספק הזה והיא ממתינה לתשובה" };
  await createLead(inquiry.id, { valueAgorot, consentAt: new Date(), consentVersion: CONSENT_VERSION });
  await notify([
    {
      supplierId: deal.supplierId,
      kind: "NEW_INQUIRY",
      title: `פנייה חדשה מלקוח חדש: ${customer.businessName}`,
      body: `בעקבות מבצע: ${deal.productName}: ${dealText}${valueAgorot ? ` · שווי של כ-${shekels(valueAgorot)} בחודש` : ""}. פרטי הקשר של הלקוח בפנייה; צרו איתו קשר.`,
      href: `/supplier/inquiries/${inquiry.id}`,
    },
  ]);
  await audit({
    action: "inquiry.sent",
    targetType: "inquiry",
    targetId: inquiry.id,
    details: { supplierId: deal.supplierId, deal: true },
  });
  revalidatePath("/customer", "layout");
  redirect(`/customer/inquiries/${inquiry.id}?sent=1`);
}

/** תעודת עוסק מורשה / תעודת התאגדות לאימות העסק. תעודה חדשה מחליפה את הקודמת וחוזרת לבדיקה */
export async function uploadBusinessDocument(
  _: FormState,
  form: FormData,
): Promise<FormState & { saved?: boolean }> {
  const session = await requireRole("CUSTOMER");
  const customer = await customerForUser(session.userId);
  if (!(await isManager(session.userId))) return { error: "רק מנהל העסק יכול להעלות תעודה" };
  if (customer.verifiedAt) return { error: "העסק כבר מאומת" };
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "נא לבחור קובץ" };
  if (await overLimit("documentUploads", customer.id)) return { error: limitMessage("documentUploads") };
  if (file.size > MAX_DOC_BYTES) return { error: "הקובץ גדול מדי (עד 5MB)" };
  const data = Buffer.from(await file.arrayBuffer());
  const contentType = detectDocType(data);
  if (!contentType) return { error: "אפשר להעלות PDF, JPG או PNG" };
  const fields = {
    fileName: file.name.slice(0, 120) || "תעודה",
    data,
    contentType,
    size: file.size,
    status: "PENDING" as const,
    rejectReason: null,
    reviewedAt: null,
  };
  await db.customerDocument.upsert({
    where: { customerId: customer.id },
    create: { customerId: customer.id, ...fields },
    update: fields,
  });
  await audit({
    action: "business.document",
    targetType: "customer",
    targetId: customer.id,
    details: { file: fields.fileName },
  });
  revalidatePath("/customer", "layout");
  revalidatePath("/admin", "layout");
  return { saved: true };
}
