import { cookies } from "next/headers";
import { clearCookie } from "@/lib/auth/cookie-policy";
import { db } from "@/lib/db";
import { GUEST_COOKIE } from "./cookie";

/** הבדיקה של האורח בדפדפן הזה, אם עדיין בתוקף ולא הועברה לחשבון */
export async function pendingGuestCheck() {
  const id = (await cookies()).get(GUEST_COOKIE)?.value;
  if (!id) return null;
  return db.guestCheck.findFirst({ where: { id, claimedAt: null, expiresAt: { gt: new Date() } } });
}

/**
 * העברת הבדיקה לחשבון העסק שנרשם: נוצרת חשבונית עם אותן שורות, והעסק ממשיך במסך בדיקת החשבונית
 * הרגיל, שם הוא רואה גם את שמות הספקים. מחזיר את מזהה החשבונית, או null כשאין מה להעביר
 */
export async function claimGuestCheck(customerId: string): Promise<string | null> {
  const check = await pendingGuestCheck();
  if (!check) return null;
  const invoice = await db.$transaction(async (tx) => {
    const claimed = await tx.guestCheck.updateMany({
      where: { id: check.id, claimedAt: null },
      data: { claimedAt: new Date(), claimedById: customerId },
    });
    if (claimed.count === 0) return null;
    return tx.invoice.create({
      data: {
        customerId,
        supplierName: check.supplierName,
        invoiceDate: check.invoiceDate,
        discountPct: check.discountPct,
        fileCount: check.fileCount,
        lines: check.lines ?? [],
      },
    });
  });
  clearCookie(await cookies(), GUEST_COOKIE);
  return invoice?.id ?? null;
}
