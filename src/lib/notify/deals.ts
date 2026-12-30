import { supplierNamer } from "@/lib/customer/anonymity";
import { db } from "@/lib/db";
import { servesCustomer } from "@/lib/geo";
import { notify } from "@/lib/notifications";
import { weekKey } from "./jobs";

/**
 * הודעה שיווקית: מבצע כמות חדש על מוצר שהמסעדה קונה, אצל ספק שמגיע אליה.
 * מופיעה במערכת לכל מסעדה עם המוצר בסל (אפשר לכבות בהגדרות); באימייל רק למי שהסכים לקבל פרסומות.
 * לכל היותר פעם בשבוע מכל ספק לכל מסעדה.
 */
export async function notifyNewDeal(
  supplierId: string,
  productId: string,
  productName: string,
  now = new Date(),
  detail?: string,
) {
  const supplier = await db.supplier.findUnique({
    where: { id: supplierId },
    select: {
      companyName: true,
      status: true,
      deliveryAreas: { select: { lat: true, lng: true, radiusKm: true, shape: true, polygon: true } },
      deliveryZones: { select: { regionId: true } },
    },
  });
  if (!supplier || supplier.status !== "APPROVED") return;
  const items = await db.basketItem.findMany({
    // לא ללקוחות שכבר קונים מהספק הזה. (ב-SQL "לא שווה" לא כולל ערך ריק, ולכן בודקים גם סל בלי ספק נוכחי)
    where: {
      productId,
      monthlyQuantity: { gt: 0 },
      basket: { OR: [{ currentSupplierId: null }, { currentSupplierId: { not: supplierId } }] },
    },
    select: {
      basket: { select: { id: true, customer: { select: { id: true, regionId: true, lat: true, lng: true } } } },
    },
  });
  const coverage = { areas: supplier.deliveryAreas, regionIds: supplier.deliveryZones.map((z) => z.regionId) };
  const week = weekKey(now);
  const seen = new Set<string>();
  const customers = items.flatMap(({ basket }) => {
    const c = basket.customer;
    if (seen.has(c.id)) return [];
    seen.add(c.id);
    const point = c.lat != null && c.lng != null ? { lat: c.lat, lng: c.lng } : null;
    return servesCustomer(coverage, { regionId: c.regionId, point }) ? [c] : [];
  });
  // השם כפי שכל מסעדה רואה אותו: מסעדה שעוד לא פנתה לספק מקבלת "ספק א׳", כמו בדף המבצעים
  const names = await Promise.all(
    customers.map(async (c) => (await supplierNamer(c.id)).name(supplierId, supplier.companyName)),
  );
  await notify(
    customers.map((c, i) => ({
      customerId: c.id,
      aboutSupplierId: supplierId,
      kind: "NEW_DEAL" as const,
      title: `מבצע חדש של ${names[i]} על ${productName}`,
      body: detail ? `${detail}. המוצר נמצא בסל שלכם.` : "מוצר שנמצא בסל שלכם. הפרטים בדף המבצעים.",
      href: "/customer/deals",
      dedupeKey: `deal:${supplierId}:${c.id}:${week}`,
    })),
  );
}
