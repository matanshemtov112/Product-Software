import { cache } from "react";
import { db } from "@/lib/db";
import { responseStats } from "@/lib/inquiry-deadlines";
import type { TrustData } from "./trust-text";

const DAY = 86_400_000;

/**
 * אותות אמינות אוטומטיים לכמה ספקים: תגובה לפניות, עמידה במה שהובטח (לפי הלקוחות),
 * שמירה על מחיר מובטח, ודיווחים מאושרים על חיוב יתר. להצגה בלבד: לא משנה את סדר ההמלצות.
 */
export async function trustData(
  supplierIds: string[],
  now = new Date(),
): Promise<Map<string, TrustData>> {
  const ids = [...new Set(supplierIds)];
  const out = new Map<string, TrustData>();
  if (!ids.length) return out;
  const [responses, feedback, guarantees, violations] = await Promise.all([
    responseStats(ids, now),
    db.orderFeedback.groupBy({
      by: ["supplierId", "answer"],
      where: {
        // תשובות שמנהל הסתיר או מחק לא נספרות
        hiddenAt: null,
        deletedAt: null,
        supplierId: { in: ids },
        createdAt: { gte: new Date(now.getTime() - 365 * DAY) },
      },
      _count: true,
    }),
    db.priceGuarantee.findMany({
      where: {
        supplierId: { in: ids },
        acceptedAt: { gte: new Date(now.getTime() - 180 * DAY) },
      },
      select: {
        supplierId: true,
        customerId: true,
        acceptedAt: true,
        _count: { select: { breaches: true } },
      },
    }),
    db.priceViolationReport.findMany({
      where: { supplierId: { in: ids }, status: "CONFIRMED" },
      select: { supplierId: true, customerId: true, createdAt: true },
    }),
  ]);
  for (const id of ids) {
    out.set(id, {
      response: responses.get(id),
      promises: { yes: 0, partial: 0, no: 0 },
      guarantees: { customers: 0, kept: 0 },
      confirmedViolations: 0,
    });
  }
  for (const f of feedback) {
    const d = out.get(f.supplierId)!;
    d.promises[
      f.answer === "YES" ? "yes" : f.answer === "PARTIAL" ? "partial" : "no"
    ] += f._count;
  }
  const recent = new Date(now.getTime() - 90 * DAY);
  for (const v of violations)
    if (v.createdAt >= recent) out.get(v.supplierId)!.confirmedViolations++;
  // לכל לקוח של הספק: שמר על המחיר אם אין חריגה מחשבונית ואין דיווח מאושר מאז שההצעה התקבלה
  const perCustomer = new Map<string, boolean>();
  for (const g of guarantees) {
    const key = `${g.supplierId}:${g.customerId}`;
    const reported = violations.some(
      (v) =>
        v.supplierId === g.supplierId &&
        v.customerId === g.customerId &&
        v.createdAt >= g.acceptedAt,
    );
    const kept = g._count.breaches === 0 && !reported;
    perCustomer.set(key, (perCustomer.get(key) ?? true) && kept);
  }
  for (const [key, kept] of perCustomer) {
    const d = out.get(key.split(":")[0])!;
    d.guarantees.customers++;
    if (kept) d.guarantees.kept++;
  }
  return out;
}

/** לספק אחד, פעם אחת לכל בקשה */
export const trustFor = cache(
  async (supplierId: string) =>
    (await trustData([supplierId])).get(supplierId)!,
);
