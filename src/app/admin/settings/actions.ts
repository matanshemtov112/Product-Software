"use server";

import { revalidatePath } from "next/cache";
import { audit } from "@/lib/audit";
import { adminAction } from "@/lib/auth/admin";
import { PLAN_OF } from "@/lib/billing/ai";
import { db } from "@/lib/db";
import { SETTINGS, setSetting, type SettingKey } from "@/lib/site-settings";

/** הפעלה או כיבוי של הגדרה (למשל הבדיקה לאורחים), עם רישום ביומן הפעולות */
export async function toggleSetting(form: FormData) {
  const session = await adminAction();
  const key = String(form.get("key") ?? "");
  if (!(key in SETTINGS)) return;
  const on = form.get("on") === "1";
  await setSetting(key as SettingKey, on, session.userId);
  await audit({ action: "setting.changed", userId: session.userId, details: { key, on } });
  revalidatePath("/admin/settings");
  revalidatePath("/");
  revalidatePath("/try");
}

/**
 * מנוי לעוזר ה-AI, ידני מהניהול עד שיחובר חיוב אמיתי: ספק מקבל Pro, מסעדה Premium, בלי תאריך סיום.
 * ביטול מסיים את המנוי עכשיו (renewsAt), וההיסטוריה נשארת
 */
export async function setAssistantSubscription(form: FormData) {
  const session = await adminAction();
  const side = String(form.get("side") ?? "");
  const orgId = String(form.get("orgId") ?? "");
  const on = form.get("on") === "1";
  if ((side !== "customer" && side !== "supplier") || !orgId) return;
  const plan = PLAN_OF[side];
  const where = side === "customer" ? { customerId: orgId } : { supplierId: orgId };
  const exists =
    side === "customer"
      ? await db.customer.count({ where: { id: orgId } })
      : await db.supplier.count({ where: { id: orgId } });
  if (!exists) return;
  const now = new Date();
  const active = await db.subscription.findMany({
    where: { ...where, plan, OR: [{ renewsAt: null }, { renewsAt: { gt: now } }] },
    select: { id: true },
  });
  if (on && !active.length) {
    await db.subscription.create({ data: { ...where, plan, priceAgorot: 0, renewsAt: null } });
  } else if (!on && active.length) {
    await db.subscription.updateMany({ where: { id: { in: active.map((a) => a.id) } }, data: { renewsAt: now } });
  } else return;
  await audit({
    action: "subscription.assistant",
    userId: session.userId,
    targetType: side,
    targetId: orgId,
    details: { plan, on },
  });
  revalidatePath("/admin/settings");
}
