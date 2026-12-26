import { db } from "@/lib/db";
import { shekels } from "@/lib/format";
import {
  israelMonth,
  israelMonthRange,
  monthLabel,
  previousMonth,
} from "@/lib/leads";
import { LEGAL_DOCS } from "@/lib/legal/documents";
import { notify } from "@/lib/notifications";
import {
  billingActive,
  billingState,
  CHARGE_DAY,
  graceDays,
  MAX_ATTEMPTS,
  RETRY_DAYS,
  withVat,
} from "./lead-billing";
import { chargeCard } from "./provider";

const DAY = 86_400_000;

/** האם מנהל כלשהו בספק אישר את נספח התשלום בגרסה הנוכחית */
export async function annexAccepted(supplierId: string): Promise<boolean> {
  const row = await db.termsAcceptance.findFirst({
    where: {
      supplierId,
      document: "PAYMENT_ANNEX",
      version: LEGAL_DOCS.PAYMENT_ANNEX.version,
    },
    select: { id: true },
  });
  return Boolean(row);
}

/** מחשב מחדש ושומר את מצב החיוב של הספק (אחרי אישור נספח, החלפת כרטיס, חיוב שעבר או נכשל) */
export async function syncBillingStatus(supplierId: string, now = new Date()) {
  const [accepted, card, failed] = await Promise.all([
    annexAccepted(supplierId),
    db.supplierCard.findUnique({
      where: { supplierId },
      select: { expMonth: true, expYear: true },
    }),
    db.supplierCharge.findFirst({
      where: { supplierId, status: "FAILED" },
      orderBy: { createdAt: "asc" },
      select: { createdAt: true },
    }),
  ]);
  const status = billingState({
    annexAccepted: accepted,
    card,
    oldestUnpaidFailedAt: failed?.createdAt ?? null,
    now,
  });
  await db.supplier.update({
    where: { id: supplierId },
    data: { billingStatus: status },
  });
  return status;
}

/** יום בחודש לפי שעון ישראל */
function israelDayOfMonth(now: Date): number {
  return Number(
    now
      .toLocaleDateString("en-CA", { timeZone: "Asia/Jerusalem" })
      .slice(8, 10),
  );
}

/**
 * יוצר חיוב לכל ספק על הפניות בתשלום של החודש הקודם (פעם אחת לכל חודש), מהיום CHARGE_DAY בחודש.
 * נספרות רק פניות שנספרו לחיוב, עם מחיר, ובלי ערעור שעוד פתוח.
 */
export async function createMonthlyCharges(now = new Date()): Promise<number> {
  if (israelDayOfMonth(now) < CHARGE_DAY) return 0;
  const month = previousMonth(israelMonth(now));
  const { start, end } = israelMonthRange(month);
  const groups = await db.lead.groupBy({
    by: ["supplierId"],
    where: {
      createdAt: { gte: start, lt: end },
      billable: true,
      priceAgorot: { not: null },
      chargeId: null,
      OR: [{ disputeStatus: null }, { disputeStatus: "REJECTED" }],
    },
    _sum: { priceAgorot: true },
    _count: { _all: true },
  });
  let created = 0;
  for (const g of groups) {
    const amount = g._sum.priceAgorot ?? 0;
    if (amount <= 0) continue;
    const exists = await db.supplierCharge.findUnique({
      where: { supplierId_month: { supplierId: g.supplierId, month } },
      select: { id: true },
    });
    if (exists) continue;
    await db.$transaction(async (tx) => {
      const charge = await tx.supplierCharge.create({
        data: {
          supplierId: g.supplierId,
          month,
          leadCount: g._count._all,
          ...withVat(amount),
          createdAt: now,
        },
      });
      await tx.lead.updateMany({
        where: {
          supplierId: g.supplierId,
          createdAt: { gte: start, lt: end },
          billable: true,
          priceAgorot: { not: null },
          chargeId: null,
          OR: [{ disputeStatus: null }, { disputeStatus: "REJECTED" }],
        },
        data: { chargeId: charge.id },
      });
    });
    created++;
  }
  return created;
}

/** ניסיון חיוב אחד. מחזיר את המצב אחרי הניסיון */
export async function attemptCharge(
  chargeId: string,
  now = new Date(),
): Promise<"PAID" | "FAILED" | "SKIPPED"> {
  const charge = await db.supplierCharge.findUnique({
    where: { id: chargeId },
    include: { supplier: { select: { billingCard: true } } },
  });
  if (!charge || charge.status === "PAID" || charge.status === "WAIVED")
    return "SKIPPED";
  const card = charge.supplier.billingCard;
  const result = card
    ? await chargeCard(card, charge.totalAgorot)
    : { ok: false as const, reason: "אין כרטיס אשראי" };
  const label = `החיוב על הפניות של ${monthLabel(charge.month)}`;
  if (result.ok) {
    await db.supplierCharge.update({
      where: { id: charge.id },
      data: {
        status: "PAID",
        paidAt: now,
        attempts: { increment: 1 },
        lastAttemptAt: now,
        providerRef: result.ref,
        invoiceUrl: result.invoiceUrl,
        failureReason: null,
      },
    });
    await notify([
      {
        supplierId: charge.supplierId,
        kind: "ACCOUNT_STATUS",
        title: `${label} עבר: ${shekels(charge.totalAgorot)}`,
        body: `${charge.leadCount === 1 ? "פנייה אחת" : `${charge.leadCount} פניות`}, כולל מע״מ. הפירוט בעמוד חיוב ותשלום.`,
        href: "/supplier/billing",
        dedupeKey: `charge-paid:${charge.id}`,
      },
    ]);
  } else {
    await db.supplierCharge.update({
      where: { id: charge.id },
      data: {
        status: "FAILED",
        attempts: { increment: 1 },
        lastAttemptAt: now,
        failureReason: result.reason,
      },
    });
    await notify([
      {
        supplierId: charge.supplierId,
        kind: "ACCOUNT_STATUS",
        title: `${label} לא עבר`,
        body: `${result.reason}. עדכנו כרטיס אשראי תוך ${graceDays()} ימים, אחרת לא תקבלו פניות חדשות עד שהחיוב יוסדר.`,
        href: "/supplier/billing",
        dedupeKey: `charge-failed:${charge.id}:${charge.attempts + 1}`,
      },
    ]);
  }
  await syncBillingStatus(charge.supplierId, now);
  return result.ok ? "PAID" : "FAILED";
}

/** חיובים שמחכים לניסיון: חדשים, או שנכשלו לפני RETRY_DAYS ועוד לא מיצו את הניסיונות */
export async function chargesDue(now = new Date()) {
  return db.supplierCharge.findMany({
    where: {
      OR: [
        { status: "PENDING" },
        {
          status: "FAILED",
          attempts: { lt: MAX_ATTEMPTS },
          lastAttemptAt: { lte: new Date(now.getTime() - RETRY_DAYS * DAY) },
        },
      ],
    },
    select: { id: true },
  });
}

/**
 * העבודה החודשית (רצה עם שאר העבודות השעתיות): רק כשהחיוב פעיל.
 * יוצרת את החיובים של החודש הקודם, מנסה לחייב, ומעדכנת את מצב החיוב של ספקים שהחסד שלהם נגמר.
 */
export async function runBillingJobs(now = new Date()) {
  if (!billingActive()) return;
  await createMonthlyCharges(now);
  for (const c of await chargesDue(now)) await attemptCharge(c.id, now);
  // ספקים עם חיוב שנכשל: אחרי זמן החסד עוברים ל-OVERDUE. וכרטיס שפג: NOT_READY
  const suppliers = await db.supplier.findMany({
    where: {
      OR: [
        { charges: { some: { status: "FAILED" } } },
        { billingCard: { isNot: null } },
      ],
    },
    select: { id: true },
  });
  for (const s of suppliers) await syncBillingStatus(s.id, now);
}
