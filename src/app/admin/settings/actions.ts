"use server";

import { revalidatePath } from "next/cache";
import { audit } from "@/lib/audit";
import { adminAction } from "@/lib/auth/admin";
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
