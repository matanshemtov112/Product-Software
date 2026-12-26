import { db } from "@/lib/db";

/**
 * הגדרות שמנהל המערכת מפעיל ומכבה מהממשק (/admin/settings), בלי לשנות קוד או משתני סביבה.
 * guestInvoiceCheck: אורח בלי חשבון יכול לצלם חשבונית ולראות כמה יחסוך, בלי שמות הספקים.
 * מיועד לתקופת גיוס הלקוחות, וכבוי כשמתחילים לגבות תשלום. ברירת מחדל: פועל
 * aiAssistantsPaid: עוזר ה-AI (למסעדות ולספקים) בתשלום. כבוי = חינם לכולם (הפיילוט). ראו src/lib/billing/ai.ts
 */
export const SETTINGS = {
  guestInvoiceCheck: { label: "בדיקת חשבונית לאורחים, בלי הרשמה", default: true },
  aiAssistantsPaid: { label: "עוזר AI בתשלום", default: false },
} as const;

export type SettingKey = keyof typeof SETTINGS;

export async function settingOn(key: SettingKey): Promise<boolean> {
  const row = await db.siteSetting.findUnique({ where: { key } });
  return row ? row.value === "1" : SETTINGS[key].default;
}

export async function setSetting(key: SettingKey, on: boolean, userId: string) {
  await db.siteSetting.upsert({
    where: { key },
    create: { key, value: on ? "1" : "0", updatedById: userId },
    update: { value: on ? "1" : "0", updatedById: userId },
  });
}
