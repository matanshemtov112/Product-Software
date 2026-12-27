import { Prisma } from "@prisma/client";
import { audit } from "@/lib/audit";
import { db } from "@/lib/db";
import { purgeOldInvoices } from "@/lib/invoices/retention";
import { finalizeDueDeletions } from "./account-deletion";

const DAY = 86_400_000;

/**
 * זמני שמירה של מידע אישי (הצעה, לאישור עורך הדין). מוצגים גם בדף הפרטיות.
 * מה שלא מופיע כאן נשמר כל עוד החשבון פעיל, ונמחק או מוחלף כשמוחקים את החשבון.
 */
export const RETENTION = {
  /** כתובת IP ביומן הפעולות: נמחקת, הפעולה עצמה נשארת */
  auditIpDays: 180,
  /** תוכן אימיילים שנשלחו: נמחק; הנמען, הנושא והסטטוס נשארים לבדיקת שליחה */
  emailBodyDays: 90,
  /** רשומת האימייל כולה */
  emailRecordDays: 365,
  /** קודי אימות SMS (נשמרים מגובבים) */
  phoneCodeDays: 1,
  /** אותות ביקוש (איזה עסק התעניין באיזה מוצר); הסטטיסטיקה לספקים משתמשת רק ב-28 הימים האחרונים */
  demandSignalDays: 180,
  /** מסמך אימות שנדחה */
  rejectedDocumentDays: 90,
  /** תעודת עוסק של עסק שאושרה: אחרי האישור נשאר רק הסימון "מאומת", הקובץ נמחק */
  approvedCustomerDocumentDays: 365,
  /** מסמך אימות שפג תוקפו */
  expiredDocumentDays: 365,
  /** תקופת החרטה אחרי בקשה למחיקת חשבון */
  deletionGraceDays: 30,
} as const;

const ago = (now: Date, days: number) => new Date(now.getTime() - days * DAY);

/** מחיקה וקיצוץ של מידע ישן לפי RETENTION. רץ פעם ביום מתוך המשימות התקופתיות */
export async function runRetention(now = new Date()) {
  const auditIps = await db.$executeRaw`
    UPDATE "AuditLog"
    SET ip = NULL,
        details = CASE WHEN jsonb_typeof(details) = 'object' THEN details - 'ip' ELSE details END
    WHERE "createdAt" < ${ago(now, RETENTION.auditIpDays)}
      AND (ip IS NOT NULL OR (jsonb_typeof(details) = 'object' AND details ? 'ip'))`;
  const emailBodies = await db.emailMessage.updateMany({
    where: { createdAt: { lt: ago(now, RETENTION.emailBodyDays) }, NOT: { text: "" } },
    data: { text: "", unsubscribeUrl: null },
  });
  const emailRecords = await db.emailMessage.deleteMany({
    where: { createdAt: { lt: ago(now, RETENTION.emailRecordDays) } },
  });
  const phoneCodes = await db.phoneCode.deleteMany({
    where: { createdAt: { lt: ago(now, RETENTION.phoneCodeDays) } },
  });
  const demandSignals = await db.demandSignal.deleteMany({
    where: { day: { lt: ago(now, RETENTION.demandSignalDays) } },
  });
  const documents = await db.supplierDocument.deleteMany({
    where: {
      OR: [
        { status: "REJECTED", updatedAt: { lt: ago(now, RETENTION.rejectedDocumentDays) } },
        { validUntil: { lt: ago(now, RETENTION.expiredDocumentDays) } },
      ],
    },
  });
  // מסמכי אימות של עסקים (תעודת עוסק): שנדחו אחרי 90 יום, שאושרו אחרי שנה (הסימון "מאומת" נשאר)
  const customerDocuments = await db.customerDocument.deleteMany({
    where: {
      OR: [
        { status: "REJECTED", updatedAt: { lt: ago(now, RETENTION.rejectedDocumentDays) } },
        { status: "APPROVED", updatedAt: { lt: ago(now, RETENTION.approvedCustomerDocumentDays) } },
      ],
    },
  });
  const invoices = await purgeOldInvoices(now);
  const accounts = await finalizeDueDeletions(now);

  const counts = {
    auditIps,
    emailBodies: emailBodies.count,
    emailRecords: emailRecords.count,
    phoneCodes: phoneCodes.count,
    demandSignals: demandSignals.count,
    documents: documents.count,
    customerDocuments: customerDocuments.count,
    invoices,
    accounts,
  };
  if (Object.values(counts).some((n) => n > 0))
    await audit({ action: "privacy.retention", actor: "מערכת", details: counts as unknown as Prisma.InputJsonObject });
  return counts;
}
