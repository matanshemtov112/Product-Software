"use server";

import { cookies } from "next/headers";
import { audit } from "@/lib/audit";
import { getSession } from "@/lib/auth/current";
import {
  buildConsent,
  CONSENT_COOKIE,
  CONSENT_MAX_AGE_DAYS,
  OPTIONAL_CATEGORIES,
  serializeConsent,
  type ConsentChoice,
} from "./consent";
import { COOKIES } from "./registry";

/** שומר את הבחירה מהבאנר או מעמוד /cookies. עובד גם לפני שהדף סיים להיטען (טופס רגיל) */
export async function saveCookieConsent(form: FormData) {
  const raw = String(form.get("choice") ?? "");
  const choice: ConsentChoice = raw === "accept" || raw === "reject" ? raw : "custom";
  const picked = Object.fromEntries(OPTIONAL_CATEGORIES.map((c) => [c, form.get(c) === "on"]));
  const consent = buildConsent(choice, picked);

  const store = await cookies();
  store.set(CONSENT_COOKIE, serializeConsent(consent), {
    // לא httpOnly: סקריפטים עתידיים בדפדפן צריכים לבדוק את הבחירה לפני שהם נטענים. אין בה סוד
    httpOnly: false,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: CONSENT_MAX_AGE_DAYS * 86_400,
    path: "/",
  });
  // ביטול הסכמה: מוחקים עוגיות של קטגוריות שנדחו
  for (const c of COOKIES) {
    if (c.category !== "essential" && !consent[c.category]) store.delete(c.name);
  }
  // תיעוד הבחירה רק למשתמשים מחוברים (בלי לאסוף מידע על מבקרים אנונימיים)
  const session = await getSession();
  if (session) {
    await audit({
      action: "cookies.consent",
      userId: session.userId,
      actor: session.name,
      details: { v: consent.v, preferences: consent.preferences, analytics: consent.analytics, marketing: consent.marketing },
    });
  }
}
