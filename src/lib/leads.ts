/**
 * פניות כמקור הכנסה: כל פנייה של עסק לספק היא "ליד" שהספק מחויב עליו לפי שווי הסל.
 * בשלב הזה רק סופרים ושומרים (בלי גבייה). המחיר לכל פנייה ייקבע בהמשך (priceAgorot נשאר null).
 *
 * החוקים (אושרו ע״י בעל המוצר, 2026-12-22):
 * - שווי הפנייה = הסה״כ החודשי של המוצרים מהסל שהספק מוכר, במחירים שלו, ללא מע״מ.
 * - לא נספרת לחיוב: כפילות (אותו עסק ואותו ספק ב-60 הימים הקודמים), לקוח קיים של הספק,
 *   וערעור של הספק תוך 7 ימים שהאדמין אישר.
 * - בקשת השוואה מהספק הנוכחי ("תשווה לי מחיר") היא בחינם ואינה פנייה.
 * - הספק יכול להגביל את מספר הפניות בחודש ואת שווי הסל המינימלי.
 */
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { LEGAL_DOCS } from "@/lib/legal/documents";
import { billingActive, billingAllowsLeads, leadPrice } from "@/lib/billing/lead-billing";
import { notify, type NewNotification } from "@/lib/notifications";

/**
 * גרסת ההסכמה להעברת הפרטים, שנשמרת בכל פנייה. העסק מאשר אותה פעם אחת בהרשמה (CONTACT_SHARING),
 * ובחלון הפנייה רואה שהשליחה היא ההסכמה לפנייה הזאת.
 */
export const CONSENT_VERSION = LEGAL_DOCS.CONTACT_SHARING.version;

export type LeadEventKind =
  | "FORM_OPENED"
  | "SENT"
  | "SUPPLIER_OPENED"
  | "SUPPLIER_CALL"
  | "SUPPLIER_WHATSAPP"
  | "SUPPLIER_EMAIL"
  | "CUSTOMER_CONFIRMED_YES"
  | "CUSTOMER_CONFIRMED_NO";

export interface LeadEventInput {
  kind: LeadEventKind;
  supplierId: string;
  customerId?: string | null;
  inquiryId?: string | null;
  basketId?: string | null;
  /** פרט נוסף, למשל "deal" */
  via?: string | null;
}

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/** פנייה חוזרת לאותו ספק בתוך התקופה הזאת לא נספרת שוב */
export const DUPLICATE_DAYS = 60;
/** כמה זמן אחרי הפנייה הספק יכול לערער עליה */
export const DISPUTE_DAYS = 7;
/** אחרי כמה זמן שואלים את העסק "הספק יצר איתכם קשר?" */
export const ASK_CONTACT_HOURS = 48;
/** ההודעה לעסק כשהספק לא מקבל פניות (תקרה מלאה או סל קטן מהמינימום); בלי לפרט למה */
export const GATE_CLOSED_MESSAGE = "הספק לא מקבל פניות כרגע";

export type NotBillableReason = "FREE_PERIOD" | "DUPLICATE" | "EXISTING_CUSTOMER" | "DISPUTE_APPROVED";

export const NOT_BILLABLE_LABEL: Record<NotBillableReason, string> = {
  FREE_PERIOD: "החודש הראשון שלכם באתר, בחינם",
  DUPLICATE: `פנייה חוזרת מאותו עסק בתוך ${DUPLICATE_DAYS} יום`,
  EXISTING_CUSTOMER: "העסק כבר לקוח שלכם",
  DISPUTE_APPROVED: "הערעור שלכם התקבל",
};

export function notBillableLabel(reason: string | null | undefined): string {
  if (!reason) return "";
  return NOT_BILLABLE_LABEL[reason as NotBillableReason] ?? reason;
}

/** סיבות לערעור של ספק על פנייה */
export const DISPUTE_REASONS = {
  WRONG_NUMBER: "מספר הטלפון שגוי או לא עונה",
  NOT_A_BUSINESS: "זה לא עסק אמיתי",
  EXISTING_CUSTOMER: "העסק כבר לקוח שלנו",
  DUPLICATE: "פנייה כפולה",
  OUT_OF_AREA: "העסק מחוץ לאזור החלוקה שלנו",
  OTHER: "אחר",
} as const;
export type DisputeReason = keyof typeof DISPUTE_REASONS;

export function isDisputeReason(v: unknown): v is DisputeReason {
  return typeof v === "string" && v in DISPUTE_REASONS;
}

export const DISPUTE_STATUS_LABEL = {
  OPEN: "ממתין לבדיקה",
  APPROVED: "התקבל",
  REJECTED: "נדחה",
} as const;

export const LEAD_EVENT_LABEL: Record<LeadEventKind, string> = {
  FORM_OPENED: "פתחו את חלון הפנייה",
  SENT: "שלחו פנייה",
  SUPPLIER_OPENED: "הספק פתח את הפנייה",
  SUPPLIER_CALL: "הספק לחץ על הטלפון",
  SUPPLIER_WHATSAPP: "הספק לחץ על וואטסאפ",
  SUPPLIER_EMAIL: "הספק לחץ על האימייל",
  CUSTOMER_CONFIRMED_YES: "העסק אישר שהספק יצר קשר",
  CUSTOMER_CONFIRMED_NO: "העסק אמר שהספק לא יצר קשר",
};

const CONTACT_KINDS: readonly LeadEventKind[] = ["SUPPLIER_CALL", "SUPPLIER_WHATSAPP", "SUPPLIER_EMAIL"];

export function isContactKind(kind: string): kind is "SUPPLIER_CALL" | "SUPPLIER_WHATSAPP" | "SUPPLIER_EMAIL" {
  return (CONTACT_KINDS as readonly string[]).includes(kind);
}

// ---------- חוקים טהורים (נבדקים ב-leads.test.ts) ----------

/**
 * האם פנייה נספרת לחיוב. לקוח קיים גובר על כפילות (הסיבה החזקה יותר מוצגת לספק).
 * previousLeadAt: הפנייה הקודמת של אותו עסק לאותו ספק (אם יש).
 */
export function billability(input: {
  createdAt: Date;
  previousLeadAt: Date | null;
  existingCustomer: boolean;
  /** סוף תקופת החינם של הספק (החודש הראשון אחרי אישור ההצטרפות) */
  freeUntil?: Date | null;
}): { billable: true; reason: null } | { billable: false; reason: NotBillableReason } {
  if (input.freeUntil && input.createdAt.getTime() < input.freeUntil.getTime()) {
    return { billable: false, reason: "FREE_PERIOD" };
  }
  if (input.existingCustomer) return { billable: false, reason: "EXISTING_CUSTOMER" };
  if (input.previousLeadAt && input.createdAt.getTime() - input.previousLeadAt.getTime() < DUPLICATE_DAYS * DAY) {
    return { billable: false, reason: "DUPLICATE" };
  }
  return { billable: true, reason: null };
}

/** האם הספק מקבל פנייה: תקרה חודשית (פניות לחיוב החודש) ושווי מינימלי */
export function gateDecision(input: {
  monthlyCap: number | null;
  usedThisMonth: number;
  minValueAgorot: number | null;
  valueAgorot: number;
}): { ok: true } | { ok: false; reason: string } {
  if (input.monthlyCap !== null && input.usedThisMonth >= input.monthlyCap) {
    return { ok: false, reason: GATE_CLOSED_MESSAGE };
  }
  if (input.minValueAgorot !== null && input.valueAgorot < input.minValueAgorot) {
    return { ok: false, reason: GATE_CLOSED_MESSAGE };
  }
  return { ok: true };
}

/** האם הספק עדיין יכול לערער על הפנייה */
export function canDispute(
  lead: { createdAt: Date; disputeStatus: string | null; billable: boolean; notBillableReason?: string | null },
  now = new Date(),
): boolean {
  if (lead.disputeStatus) return false;
  if (!lead.billable) return false;
  return now.getTime() - lead.createdAt.getTime() <= DISPUTE_DAYS * DAY;
}

/** האם הגיע הזמן לשאול את העסק "הספק יצר איתכם קשר?" */
export function contactQuestionDue(
  lead: { createdAt: Date; customerConfirmed: boolean | null },
  now = new Date(),
): boolean {
  return lead.customerConfirmed === null && now.getTime() - lead.createdAt.getTime() >= ASK_CONTACT_HOURS * HOUR;
}

/** שבוע אחרי הפנייה: תזכורת אחת לעסק */
export const REMIND_DAYS = 7;
/** אחרי כמה זמן מפסיקים לשאול ולהזכיר */
export const STOP_ASKING_DAYS = 14;

/** ההטבה על העלאת חשבונית (חודש פרמיום חינם). כבויה בפיילוט; INVOICE_REWARD=1 מפעיל את הנוסח עם ההטבה */
export const invoiceRewardActive = () => process.env.INVOICE_REWARD === "1";

/**
 * מה להזכיר לעסק אחרי הפנייה:
 * - לא ענה אם הספק יצר קשר: שואלים שוב פעם אחת, בין יום 7 ליום 14.
 * - ענה שכן: מבקשים להעלות את החשבונית של הספק, מיום 7 והלאה, גם אם ענה אחרי 14 יום.
 * - ענה שלא: כלום.
 */
export function weekReminder(
  lead: {
    createdAt: Date;
    customerConfirmed: boolean | null;
    invoiceUploadedAt?: Date | null;
    invoiceDeclinedAt?: Date | null;
  },
  now = new Date(),
): "ASK_AGAIN" | "UPLOAD_INVOICE" | null {
  const age = now.getTime() - lead.createdAt.getTime();
  if (age < REMIND_DAYS * DAY) return null;
  if (lead.customerConfirmed === null) return age < STOP_ASKING_DAYS * DAY ? "ASK_AGAIN" : null;
  if (lead.invoiceUploadedAt || lead.invoiceDeclinedAt) return null;
  return lead.customerConfirmed ? "UPLOAD_INVOICE" : null;
}

/** החלון הקופץ לעסק: שאלה אחת בכל פעם */
export type LeadPrompt =
  | { kind: "CONTACT"; inquiryId: string; supplierName: string }
  | { kind: "INVOICE"; inquiryId: string; supplierName: string; title: string; body: string };

/**
 * מה להקפיץ לעסק על המסך, באותו זמן שנשלחות ההודעות:
 * - "הספק יצר איתכם קשר?" מ-48 שעות אחרי הפנייה, עד שעונים (ועד 14 יום).
 * - "העלו את החשבונית" מיום 7 למי שענה "כן", עד שמעלים חשבונית או אומרים שלא הזמינו.
 */
export async function leadPrompt(customerId: string, now = new Date()): Promise<LeadPrompt | null> {
  const contact = await db.lead.findFirst({
    where: {
      customerId,
      customerConfirmed: null,
      createdAt: {
        lte: new Date(now.getTime() - ASK_CONTACT_HOURS * HOUR),
        gt: new Date(now.getTime() - STOP_ASKING_DAYS * DAY),
      },
    },
    orderBy: { createdAt: "asc" },
    include: { supplier: { select: { companyName: true } } },
  });
  if (contact) return { kind: "CONTACT", inquiryId: contact.inquiryId, supplierName: contact.supplier.companyName };
  const invoice = await db.lead.findFirst({
    where: {
      customerId,
      customerConfirmed: true,
      invoiceUploadedAt: null,
      invoiceDeclinedAt: null,
      createdAt: { lte: new Date(now.getTime() - REMIND_DAYS * DAY) },
    },
    orderBy: { createdAt: "asc" },
    include: { supplier: { select: { companyName: true } } },
  });
  if (!invoice) return null;
  const name = invoice.supplier.companyName;
  return { kind: "INVOICE", inquiryId: invoice.inquiryId, supplierName: name, ...invoiceRequestText(name) };
}

/** העסק העלה חשבונית מתוך הבקשה של הפנייה: הבקשה נעלמת */
export async function attachLeadInvoice(inquiryId: string, customerId: string, invoiceId: string) {
  await db.lead.updateMany({
    where: { inquiryId, customerId, invoiceUploadedAt: null },
    data: { invoiceId, invoiceUploadedAt: new Date() },
  });
  await markInvoiceRequestRead(inquiryId, customerId);
}

/** הבקשה כבר טופלה: ההתראה עליה לא נשארת כלא נקראה */
async function markInvoiceRequestRead(inquiryId: string, customerId: string) {
  await db.notification.updateMany({
    where: { dedupeKey: `lead-invoice:${inquiryId}`, customerId, read: false },
    data: { read: true },
  });
}

/** העסק אמר שבסוף לא הזמין מהספק: לא מבקשים ממנו חשבונית */
export async function declineLeadInvoice(inquiryId: string, customerId: string) {
  await db.lead.updateMany({
    where: { inquiryId, customerId, invoiceUploadedAt: null, invoiceDeclinedAt: null },
    data: { invoiceDeclinedAt: new Date() },
  });
  await markInvoiceRequestRead(inquiryId, customerId);
}

/** ההתראה לעסק: להעלות את החשבונית של הספק. פעם אחת לכל פנייה */
export function invoiceRequestNotification(
  lead: { customerId: string; supplierId: string; inquiryId: string },
  supplierName: string,
): NewNotification {
  return {
    customerId: lead.customerId,
    aboutSupplierId: lead.supplierId,
    kind: "ORDER_FEEDBACK_REQUEST",
    ...invoiceRequestText(supplierName),
    href: `/customer/invoices/new?lead=${lead.inquiryId}`,
    dedupeKey: `lead-invoice:${lead.inquiryId}`,
  };
}

/** נוסח הבקשה להעלות חשבונית של הספק. עם ההטבה (אחרי הפיילוט): חודש פרמיום חינם */
export function invoiceRequestText(supplierName: string, reward = invoiceRewardActive()) {
  return reward
    ? {
        title: `העלו את החשבונית של ${supplierName} וקבלו חודש פרמיום חינם, בלי מאמץ`,
        body: "צלמו או העלו את החשבונית. נבדוק בשבילכם שהמחירים תואמים להצעה, ותקבלו חודש חינם של המעקב האוטומטי.",
      }
    : {
        title: `סגרתם עם ${supplierName}? העלו את החשבונית`,
        body: "צלמו או העלו את החשבונית של הספק, ונבדוק בשבילכם שהמחירים תואמים להצעה שקיבלתם.",
      };
}

/** "YYYY-MM" של התאריך לפי שעון ישראל */
export function israelMonth(d: Date): string {
  return d.toLocaleDateString("en-CA", { timeZone: "Asia/Jerusalem" }).slice(0, 7);
}

/** ההפרש של שעון ישראל מ-UTC בדקות, ברגע הנתון */
function israelOffsetMinutes(at: Date): number {
  const name =
    new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Jerusalem", timeZoneName: "shortOffset" })
      .formatToParts(at)
      .find((p) => p.type === "timeZoneName")?.value ?? "GMT+2";
  const m = /GMT([+-])(\d+)(?::(\d+))?/.exec(name);
  if (!m) return 120;
  return (m[1] === "-" ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3] ?? 0));
}

/** תחילת החודש הקלנדרי (חצות בישראל) של "YYYY-MM", והחודש שאחריו */
export function israelMonthRange(month: string): { start: Date; end: Date } {
  const [y, m] = month.split("-").map(Number);
  const at = (year: number, mon: number) => {
    const utcMidnight = Date.UTC(year, mon - 1, 1);
    // ההפרש בחצות המקומי: מנחשים לפי חצות UTC ומתקנים פעם אחת (מעברי שעון לא קורים בחצות בישראל)
    const guess = utcMidnight - israelOffsetMinutes(new Date(utcMidnight)) * 60_000;
    return new Date(utcMidnight - israelOffsetMinutes(new Date(guess)) * 60_000);
  };
  return { start: at(y, m), end: m === 12 ? at(y + 1, 1) : at(y, m + 1) };
}

/** החודש הקודם ל-"YYYY-MM" */
export function previousMonth(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
}

/** שם החודש בעברית, למשל "דצמבר 2026" */
export function monthLabel(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, 15)).toLocaleDateString("he-IL", { month: "long", year: "numeric" });
}

// ---------- מסד ----------

/** רישום אירוע במשפך. לא זורק שגיאה: מעקב לא אמור לשבור דף */
export async function recordLeadEvent(event: LeadEventInput): Promise<void> {
  try {
    await db.leadEvent.create({
      data: {
        kind: event.kind,
        supplierId: event.supplierId,
        customerId: event.customerId ?? null,
        inquiryId: event.inquiryId ?? null,
        basketId: event.basketId ?? null,
        via: event.via ?? null,
      },
    });
    if (event.inquiryId && isContactKind(event.kind)) {
      // הלחיצה הראשונה על פרטי הקשר
      await db.lead.updateMany({
        where: { inquiryId: event.inquiryId, supplierId: event.supplierId, supplierContactedAt: null },
        data: { supplierContactedAt: new Date() },
      });
    }
  } catch (e) {
    console.error("recordLeadEvent", e);
  }
}

/** הספק פתח את הפנייה: נרשם פעם אחת בלבד (הפתיחה הראשונה) */
export async function markSupplierOpened(inquiryId: string, supplierId: string): Promise<void> {
  try {
    const lead = await db.lead.findUnique({
      where: { inquiryId },
      select: { supplierId: true, customerId: true, supplierOpenedAt: true },
    });
    if (!lead || lead.supplierId !== supplierId || lead.supplierOpenedAt) return;
    const { count } = await db.lead.updateMany({
      where: { inquiryId, supplierOpenedAt: null },
      data: { supplierOpenedAt: new Date() },
    });
    if (count > 0) {
      await recordLeadEvent({ kind: "SUPPLIER_OPENED", supplierId, customerId: lead.customerId, inquiryId });
    }
  } catch (e) {
    console.error("markSupplierOpened", e);
  }
}

/** כמה פניות לחיוב הספק קיבל בחודש הקלנדרי הנוכחי (לתקרה החודשית) */
export async function billableLeadsThisMonth(supplierId: string, now = new Date()): Promise<number> {
  const { start, end } = israelMonthRange(israelMonth(now));
  return db.lead.count({ where: { supplierId, billable: true, createdAt: { gte: start, lt: end } } });
}

/** האם הספק מקבל עכשיו פנייה בשווי הזה (תקרה חודשית, שווי סל מינימלי) */
export async function leadGate(
  supplierId: string,
  valueAgorot: number,
): Promise<{ ok: true } | { ok: false; reason: string }> {
  const supplier = await db.supplier.findUnique({
    where: { id: supplierId },
    select: { leadMonthlyCap: true, leadMinValueAgorot: true, billingStatus: true, freeUntil: true },
  });
  if (!supplier) return { ok: false, reason: GATE_CLOSED_MESSAGE };
  // כשהחיוב פעיל: ספק בלי נספח מאושר וכרטיס (אחרי תקופת החינם), או עם חוב, לא מקבל פניות
  if (billingActive() && !billingAllowsLeads(supplier)) return { ok: false, reason: GATE_CLOSED_MESSAGE };
  const usedThisMonth = supplier.leadMonthlyCap === null ? 0 : await billableLeadsThisMonth(supplierId);
  return gateDecision({
    monthlyCap: supplier.leadMonthlyCap,
    usedThisMonth,
    minValueAgorot: supplier.leadMinValueAgorot,
    valueAgorot,
  });
}

/** האם העסק כבר עובד עם הספק: ספק נוכחי באחד הסלים, פנייה או השוואה שהתקבלו, או מחיר מובטח */
export async function isExistingCustomer(
  customerId: string,
  supplierId: string,
  excludeInquiryId?: string,
): Promise<boolean> {
  const [basket, inquiry, match, guarantee] = await Promise.all([
    db.basket.findFirst({ where: { customerId, currentSupplierId: supplierId }, select: { id: true } }),
    db.negotiationRequest.findFirst({
      where: {
        customerId,
        supplierId,
        outcome: "ACCEPTED",
        ...(excludeInquiryId ? { id: { not: excludeInquiryId } } : {}),
      },
      select: { id: true },
    }),
    db.matchRequest.findFirst({ where: { customerId, supplierId, outcome: "ACCEPTED" }, select: { id: true } }),
    db.priceGuarantee.findFirst({ where: { customerId, supplierId }, select: { id: true } }),
  ]);
  return Boolean(basket || inquiry || match || guarantee);
}

/** יצירת רשומת הליד לפנייה שנשלחה: שווי, הסכמה, והאם נספרת לחיוב (כפילות, לקוח קיים) */
export async function createLead(
  inquiryId: string,
  input: { valueAgorot: number; consentAt: Date; consentVersion: string },
): Promise<void> {
  const inquiry = await db.negotiationRequest.findUnique({
    where: { id: inquiryId },
    select: { id: true, customerId: true, supplierId: true, basketId: true, createdAt: true, deal: true, lead: true },
  });
  if (!inquiry || inquiry.lead) return;
  const { customerId, supplierId } = inquiry;
  const now = new Date();
  const [previous, existing, supplier] = await Promise.all([
    db.lead.findFirst({
      where: { customerId, supplierId, createdAt: { gt: new Date(now.getTime() - DUPLICATE_DAYS * DAY) } },
      orderBy: { createdAt: "desc" },
      select: { createdAt: true },
    }),
    isExistingCustomer(customerId, supplierId, inquiryId),
    db.supplier.findUnique({ where: { id: supplierId }, select: { freeUntil: true } }),
  ]);
  const rule = billability({
    createdAt: now,
    previousLeadAt: previous?.createdAt ?? null,
    existingCustomer: existing,
    freeUntil: supplier?.freeUntil ?? null,
  });
  try {
    await db.lead.create({
      data: {
        inquiryId,
        customerId,
        supplierId,
        createdAt: now,
        valueAgorot: Math.max(0, Math.round(input.valueAgorot)),
        billable: rule.billable,
        notBillableReason: rule.reason,
        // המחיר לפי טבלת נספח א׳ (LEAD_PRICE_TABLE); בלי טבלה נשאר null ולא נגבה
        priceAgorot: rule.billable ? leadPrice(Math.max(0, Math.round(input.valueAgorot))) : null,
        consentAt: input.consentAt,
        consentVersion: input.consentVersion,
      },
    });
  } catch (e) {
    // נוצר במקביל (inquiryId ייחודי)
    if ((e as Prisma.PrismaClientKnownRequestError).code === "P2002") return;
    throw e;
  }
  await recordLeadEvent({
    kind: "SENT",
    supplierId,
    customerId,
    inquiryId,
    basketId: inquiry.basketId,
    via: inquiry.deal ? "deal" : null,
  });
}

/** תשובת העסק לשאלה "הספק יצר איתכם קשר?" */
export async function confirmContact(inquiryId: string, customerId: string, contacted: boolean): Promise<void> {
  const lead = await db.lead.findUnique({ where: { inquiryId } });
  if (!lead || lead.customerId !== customerId) return;
  const changed = lead.customerConfirmed !== contacted;
  await db.lead.update({
    where: { id: lead.id },
    data: { customerConfirmed: contacted, customerConfirmedAt: new Date() },
  });
  // ענו "כן" אחרי שעבר שבוע (גם אחרי 14 יום): הבקשה להעלות חשבונית נשלחת מיד.
  // לפני שבוע היא נשלחת ביום 7 עם שאר התזכורות.
  if (contacted && weekReminder({ ...lead, customerConfirmed: true }) === "UPLOAD_INVOICE") {
    const supplier = await db.supplier.findUnique({ where: { id: lead.supplierId }, select: { companyName: true } });
    if (supplier) await notify([invoiceRequestNotification(lead, supplier.companyName)]);
  }
  if (changed) {
    await recordLeadEvent({
      kind: contacted ? "CUSTOMER_CONFIRMED_YES" : "CUSTOMER_CONFIRMED_NO",
      supplierId: lead.supplierId,
      customerId,
      inquiryId,
    });
  }
}

/** האם לשאול את העסק עכשיו "הספק יצר איתכם קשר?" (48 שעות אחרי השליחה, ועוד לא ענה) */
export async function shouldAskContact(inquiryId: string): Promise<boolean> {
  const lead = await db.lead.findUnique({
    where: { inquiryId },
    select: { createdAt: true, customerConfirmed: true },
  });
  return lead ? contactQuestionDue(lead) : false;
}

/** ערעור של ספק על פנייה (תוך 7 ימים). מחזיר הודעת שגיאה או null */
export async function disputeLead(
  leadId: string,
  supplierId: string,
  reason: DisputeReason,
  note: string,
): Promise<string | null> {
  const lead = await db.lead.findFirst({ where: { id: leadId, supplierId } });
  if (!lead) return "הפנייה לא נמצאה";
  if (lead.disputeStatus) return "כבר ערערתם על הפנייה הזאת";
  if (!lead.billable) return "הפנייה הזאת ממילא לא נספרת לחיוב";
  if (!canDispute(lead)) return `אפשר לערער רק בתוך ${DISPUTE_DAYS} ימים מהפנייה`;
  const { count } = await db.lead.updateMany({
    where: { id: leadId, disputeStatus: null },
    data: {
      disputeReason: reason,
      disputeNote: note.slice(0, 500) || null,
      disputedAt: new Date(),
      disputeStatus: "OPEN",
    },
  });
  return count > 0 ? null : "כבר ערערתם על הפנייה הזאת";
}

/** החלטת האדמין על ערעור: אישור מוציא את הפנייה מהחיוב */
export async function decideDispute(leadId: string, approve: boolean): Promise<boolean> {
  const { count } = await db.lead.updateMany({
    where: { id: leadId, disputeStatus: "OPEN" },
    data: approve
      ? { disputeStatus: "APPROVED", disputeDecidedAt: new Date(), billable: false, notBillableReason: "DISPUTE_APPROVED" }
      : { disputeStatus: "REJECTED", disputeDecidedAt: new Date() },
  });
  return count > 0;
}

// ---------- דוחות ----------

export interface LeadFunnelRow {
  supplierId: string;
  month: string;
  /** עסקים שונים שראו את הספק בהשוואות */
  views: number;
  formOpened: number;
  sent: number;
  billable: number;
  /** סך שווי הסלים בפניות שנשלחו */
  valueAgorot: number;
  billableValueAgorot: number;
  opened: number;
  contacted: number;
  confirmedYes: number;
  confirmedNo: number;
  openDisputes: number;
}

const IL_MONTH = (col: string) =>
  `to_char((${col} AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Jerusalem', 'YYYY-MM')`;

/**
 * המשפך לכל ספק ולכל חודש (שעון ישראל), מ-since ואילך. supplierId מגביל לספק אחד.
 * "נשלחו", "נפתחו" ו"נוצר קשר" נספרים מטבלת הפניות; "פתחו חלון" מהאירועים; צפיות מ-SupplierView.
 */
export async function leadFunnel(opts: { since: Date; supplierId?: string }): Promise<LeadFunnelRow[]> {
  const { since, supplierId } = opts;
  const supplierFilter = (alias: string) =>
    supplierId ? `AND ${alias}."supplierId" = $2` : "";
  const params: unknown[] = supplierId ? [since, supplierId] : [since];
  const sinceDay = since.toLocaleDateString("en-CA", { timeZone: "Asia/Jerusalem" });

  const [leads, events, views] = await Promise.all([
    db.$queryRawUnsafe<
      {
        supplierId: string;
        month: string;
        sent: bigint;
        billable: bigint;
        value: bigint | null;
        billableValue: bigint | null;
        opened: bigint;
        contacted: bigint;
        yes: bigint;
        no: bigint;
        disputes: bigint;
      }[]
    >(
      `SELECT l."supplierId", ${IL_MONTH('l."createdAt"')} AS month,
        COUNT(*) AS sent,
        COUNT(*) FILTER (WHERE l.billable) AS billable,
        SUM(l."valueAgorot") AS value,
        SUM(l."valueAgorot") FILTER (WHERE l.billable) AS "billableValue",
        COUNT(l."supplierOpenedAt") AS opened,
        COUNT(l."supplierContactedAt") AS contacted,
        COUNT(*) FILTER (WHERE l."customerConfirmed" = true) AS yes,
        COUNT(*) FILTER (WHERE l."customerConfirmed" = false) AS no,
        COUNT(*) FILTER (WHERE l."disputeStatus" = 'OPEN') AS disputes
      FROM "Lead" l WHERE l."createdAt" >= $1 ${supplierFilter("l")}
      GROUP BY 1, 2`,
      ...params,
    ),
    db.$queryRawUnsafe<{ supplierId: string; month: string; formOpened: bigint }[]>(
      `SELECT e."supplierId", ${IL_MONTH('e."createdAt"')} AS month, COUNT(*) AS "formOpened"
      FROM "LeadEvent" e WHERE e.kind = 'FORM_OPENED' AND e."createdAt" >= $1 ${supplierFilter("e")}
      GROUP BY 1, 2`,
      ...params,
    ),
    db.$queryRawUnsafe<{ supplierId: string; month: string; views: bigint }[]>(
      `SELECT v."supplierId", to_char(v.day, 'YYYY-MM') AS month, COUNT(DISTINCT v."customerId") AS views
      FROM "SupplierView" v WHERE v.day >= $1::date ${supplierFilter("v")}
      GROUP BY 1, 2`,
      ...(supplierId ? [sinceDay, supplierId] : [sinceDay]),
    ),
  ]);

  const rows = new Map<string, LeadFunnelRow>();
  const row = (supplier: string, month: string) => {
    const key = `${supplier}:${month}`;
    let r = rows.get(key);
    if (!r) {
      r = {
        supplierId: supplier,
        month,
        views: 0,
        formOpened: 0,
        sent: 0,
        billable: 0,
        valueAgorot: 0,
        billableValueAgorot: 0,
        opened: 0,
        contacted: 0,
        confirmedYes: 0,
        confirmedNo: 0,
        openDisputes: 0,
      };
      rows.set(key, r);
    }
    return r;
  };
  for (const l of leads) {
    Object.assign(row(l.supplierId, l.month), {
      sent: Number(l.sent),
      billable: Number(l.billable),
      valueAgorot: Number(l.value ?? 0),
      billableValueAgorot: Number(l.billableValue ?? 0),
      opened: Number(l.opened),
      contacted: Number(l.contacted),
      confirmedYes: Number(l.yes),
      confirmedNo: Number(l.no),
      openDisputes: Number(l.disputes),
    });
  }
  for (const e of events) row(e.supplierId, e.month).formOpened = Number(e.formOpened);
  for (const v of views) row(v.supplierId, v.month).views = Number(v.views);
  return [...rows.values()].sort((a, b) => b.month.localeCompare(a.month) || b.sent - a.sent);
}
