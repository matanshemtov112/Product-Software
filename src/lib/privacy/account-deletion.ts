import { audit } from "@/lib/audit";
import { db } from "@/lib/db";

const DAY = 86_400_000;
/** תקופת החרטה: החשבון נמחק סופית 30 יום אחרי הבקשה (שווה ל-RETENTION.deletionGraceDays) */
export const DELETION_GRACE_DAYS = 30;

export const DELETED_NAME = "משתמש שנמחק";
export const DELETED_BUSINESS = "עסק שנמחק";
export const DELETED_CONTACT = "איש קשר שנמחק";

/** כתובת שלא מגיעה לשום מקום, ייחודית לכל משתמש (השדה email ייחודי) */
export function deletedEmail(userId: string) {
  return `deleted-${userId}@deleted.invalid`;
}

export function isDeletedEmail(email: string) {
  return email.endsWith("@deleted.invalid");
}

/** מתי החשבון יימחק סופית */
export function deletionDate(requestedAt: Date) {
  return new Date(requestedAt.getTime() + DELETION_GRACE_DAYS * DAY);
}

/**
 * למה אי אפשר למחוק עכשיו, או null. מנהל יחיד של עסק שיש בו עוד משתמשים צריך קודם להעביר את הניהול,
 * אחרת העסק נשאר בלי מנהל. מנהל מערכת לא מוחק את עצמו מכאן.
 */
export async function deletionBlocker(userId: string): Promise<string | null> {
  const user = await db.user.findUnique({
    where: { id: userId },
    select: { role: true, teamRole: true, customerId: true, supplierId: true },
  });
  if (!user) return "החשבון לא נמצא";
  if (user.role === "ADMIN") return "חשבון של מנהל מערכת נמחק רק על ידי מנהל מערכת אחר";
  if (user.teamRole !== "MANAGER") return null;
  for (const org of [
    user.customerId ? { customerId: user.customerId } : null,
    user.supplierId ? { supplierId: user.supplierId } : null,
  ]) {
    if (!org) continue;
    const others = await db.user.findMany({
      where: { ...org, id: { not: userId }, deletedAt: null, deletionRequestedAt: null },
      select: { teamRole: true },
    });
    if (others.length > 0 && !others.some((o) => o.teamRole === "MANAGER"))
      return "אתם המנהל היחיד בעסק ויש בו עוד משתמשים. קודם הגדירו מנהל אחר בדף הצוות, ואז אפשר למחוק את החשבון.";
  }
  return null;
}

/** בקשת מחיקה: מנתקת מכל המכשירים, והחשבון יימחק סופית אחרי 30 יום אם לא בוטלה */
export async function requestDeletion(userId: string) {
  const user = await db.user.update({
    where: { id: userId },
    data: { deletionRequestedAt: new Date(), sessionVersion: { increment: 1 } },
    select: { name: true, deletionRequestedAt: true },
  });
  await audit({
    action: "account.deletion_requested",
    userId,
    actor: user.name,
    targetType: "user",
    targetId: userId,
    details: { finalOn: deletionDate(user.deletionRequestedAt!).toISOString() },
  });
}

export async function cancelDeletion(userId: string) {
  const user = await db.user.update({
    where: { id: userId },
    data: { deletionRequestedAt: null },
    select: { name: true },
  });
  await audit({ action: "account.deletion_cancelled", userId, actor: user.name, targetType: "user", targetId: userId });
}

/** מוחק סופית את כל החשבונות שתקופת החרטה שלהם נגמרה */
export async function finalizeDueDeletions(now = new Date()) {
  const due = await db.user.findMany({
    where: { deletedAt: null, deletionRequestedAt: { lt: new Date(now.getTime() - DELETION_GRACE_DAYS * DAY) } },
    select: { id: true },
  });
  for (const { id } of due) await anonymizeUser(id, now);
  return due.length;
}

/**
 * מחיקה סופית של חשבון. השורה של המשתמש נשארת (כדי שפעולות קודמות, פניות ותשלומים יישארו עקביים),
 * אבל כל הפרטים האישיים מוחלפים, ואי אפשר להיכנס אליו יותר.
 * - בפניות ובבקשות שהספקים קיבלו: איש הקשר מוחלף ב"איש קשר שנמחק" (הספק שומר את ההצעה עצמה).
 * - כשזה המשתמש האחרון בעסק: גם העסק נמחק (שם, ח.פ., כתובת), יחד עם הסלים, החשבוניות, אותות הביקוש וההתראות.
 * - כשזה המשתמש האחרון בספק: הספק מושעה, המוצרים עוברים לארכיון, ופרטי הקשר ומסמכי האימות נמחקים.
 */
export async function anonymizeUser(userId: string, now = new Date()) {
  const user = await db.user.findUnique({
    where: { id: userId },
    select: { id: true, email: true, customerId: true, supplierId: true, deletedAt: true },
  });
  if (!user || user.deletedAt) return;
  const othersIn = (org: { customerId: string } | { supplierId: string }) =>
    db.user.count({ where: { ...org, id: { not: userId }, deletedAt: null } });
  const lastInCustomer = user.customerId ? (await othersIn({ customerId: user.customerId })) === 0 : false;
  const lastInSupplier = user.supplierId ? (await othersIn({ supplierId: user.supplierId })) === 0 : false;

  await db.$transaction(async (tx) => {
    if (user.customerId) {
      const customerId = user.customerId;
      // מה שהספקים קיבלו: פרטי הקשר שנשלחו עם הפנייה או הבקשה
      for (const table of ["NegotiationRequest", "MatchRequest"] as const) {
        const contact = { contactName: DELETED_CONTACT, email: null, phone: null };
        const patch = lastInCustomer ? { ...contact, businessName: DELETED_BUSINESS, address: null } : contact;
        await tx.$executeRawUnsafe(
          `UPDATE "${table}" SET "customerProfile" = "customerProfile" || $1::jsonb
           WHERE "customerId" = $2 AND jsonb_typeof("customerProfile") = 'object'
             AND ($3 OR "customerProfile"->>'email' = $4)`,
          JSON.stringify(patch),
          customerId,
          lastInCustomer,
          user.email,
        );
      }
      if (lastInCustomer) {
        await tx.basket.deleteMany({ where: { customerId } });
        await tx.invoice.deleteMany({ where: { customerId } });
        await tx.demandSignal.deleteMany({ where: { customerId } });
        await tx.priceAlert.deleteMany({ where: { customerId } });
        await tx.notification.deleteMany({ where: { customerId } });
        await tx.supplierBlock.deleteMany({ where: { customerId } });
        await tx.customer.update({
          where: { id: customerId },
          data: {
            businessName: DELETED_BUSINESS,
            companyNumber: null,
            address: null,
            lat: null,
            lng: null,
            locationPinned: false,
            suspectReason: null,
            suspectAt: null,
            totalVolumeMinAgorot: null,
            totalVolumeMaxAgorot: null,
            monthlyBudgetAgorot: null,
            blockedAt: now,
            deletedAt: now,
          },
        });
      }
    }
    if (user.supplierId && lastInSupplier) {
      const supplierId = user.supplierId;
      await tx.supplierDocument.deleteMany({ where: { supplierId } });
      await tx.supplierOffer.updateMany({ where: { supplierId, archivedAt: null }, data: { archivedAt: now } });
      await tx.notification.deleteMany({ where: { supplierId } });
      await tx.supplier.update({
        where: { id: supplierId },
        data: {
          status: "SUSPENDED",
          contactEmail: null,
          contactPhone: null,
          whatsappPhone: null,
          whatsappEnabled: false,
          verifiedAt: null,
          verifiedUntil: null,
          deletedAt: now,
        },
      });
    }
    await tx.phoneCode.deleteMany({ where: { userId } });
    await tx.notificationPreference.deleteMany({ where: { userId } });
    await tx.emailMessage.deleteMany({ where: { userId } });
    // ביומן הפעולות נשאר מה נעשה, בלי שם, IP ואימייל
    await tx.$executeRaw`
      UPDATE "AuditLog"
      SET actor = ${DELETED_NAME}, ip = NULL,
          details = CASE WHEN jsonb_typeof(details) = 'object' THEN details - 'ip' - 'email' ELSE details END
      WHERE "userId" = ${userId}`;
    await tx.user.update({
      where: { id: userId },
      data: {
        email: deletedEmail(userId),
        name: DELETED_NAME,
        phone: null,
        phoneVerifiedAt: null,
        authUserId: null,
        passwordHash: "!deleted",
        totpSecret: null,
        totpPendingSecret: null,
        totpEnabledAt: null,
        recoveryCodes: [],
        marketingConsentAt: null,
        marketingConsentSource: null,
        sessionVersion: { increment: 1 },
        deletedAt: now,
      },
    });
  });
  await audit({
    action: "account.deleted",
    userId,
    actor: "מערכת",
    targetType: "user",
    targetId: userId,
    details: { business: lastInCustomer || lastInSupplier },
  });
}
