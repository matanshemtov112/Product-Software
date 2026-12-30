"use server";

import { createHash } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { cookieOptions } from "@/lib/auth/cookie-policy";
import { audit, clientIp } from "@/lib/audit";
import { BOT_MESSAGE, botReason } from "@/lib/bot/guard";
import { catalogForBasket } from "@/lib/customer/catalog";
import { db } from "@/lib/db";
import { GUEST_COOKIE, GUEST_HOURS } from "@/lib/guest/cookie";
import { guestSummary } from "@/lib/guest-check";
import { checkInvoiceFiles } from "@/lib/invoices/files";
import { claudeInvoiceReader, parseInvoice, type ReadResult } from "@/lib/invoices/read";
import { LIMITS, rateLimit } from "@/lib/rate-limit";
import { settingOn } from "@/lib/site-settings";

const schema = z.object({
  city: z.string().trim().min(2, "באיזו עיר העסק?").max(60),
  regionId: z.string().min(1, "נא לבחור אזור"),
  invoicesPerMonth: z.coerce.number().min(0.25).max(31).default(4),
});

/** לבדיקות בלבד, כמו בחשבון העסק: תשובה קבועה במקום Claude. לא פעיל בייצור */
function fakeReading(names: string[]): ReadResult | null {
  const fake = process.env.INVOICE_FAKE_RESULT;
  if (!fake || process.env.NODE_ENV === "production") return null;
  return parseInvoice(fake, names);
}

const ipHash = (ip: string | null) =>
  createHash("sha256")
    .update(`${process.env.SESSION_SECRET ?? ""}:${ip ?? "unknown"}`)
    .digest("hex")
    .slice(0, 32);

/**
 * בדיקה של אורח: קוראים את החשבונית, משווים לספקים שמגיעים לעיר שבחר, ושומרים רק את השורות
 * והסיכום (בלי הקובץ) ל-24 שעות. התוצאה לא כוללת שמות ספקים
 */
export async function guestCheck(_: { error?: string }, form: FormData): Promise<{ error?: string }> {
  if (!(await settingOn("guestInvoiceCheck"))) return { error: "הבדיקה בלי הרשמה סגורה כרגע. אפשר להירשם בחינם." };
  const ip = await clientIp();
  if (await botReason(form, { ip, minSeconds: 4 })) return { error: BOT_MESSAGE };
  const parsed = schema.safeParse(Object.fromEntries([...form].filter(([, v]) => typeof v === "string")));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "פרטים חסרים" };
  const region = await db.region.findUnique({ where: { id: parsed.data.regionId }, select: { id: true } });
  if (!region) return { error: "נא לבחור אזור" };

  const key = ipHash(ip);
  const okHour = await rateLimit.hit(`guestCheckHour:${key}`, LIMITS.guestCheckHour);
  const okDay = await rateLimit.hit(`guestCheckDay:${key}`, LIMITS.guestCheckDay);
  if (!okHour || !okDay) {
    await audit({ action: "rate.limited", actor: "guest", details: { kind: "guestCheck" } });
    return { error: "בדקתם כבר כמה חשבוניות. כדי להמשיך, הירשמו בחינם ותוכלו לבדוק כמה שתרצו." };
  }
  if (!(await rateLimit.hit("guestCheckAll:all", LIMITS.guestCheckAll)))
    return { error: "הרבה בדיקות היום. נסו שוב מחר, או הירשמו בחינם." };

  const checked = await checkInvoiceFiles(form.getAll("pages"));
  if (!checked.ok) return { error: checked.error };
  const catalog = await catalogForBasket();
  const forReader = catalog.map((c) => ({
    name: c.name,
    unit: c.unit as "KG" | "LITER" | "UNIT",
    category: c.parentCategory ? `${c.parentCategory} / ${c.category}` : c.category,
    aliases: c.aliases ?? [],
  }));
  const result = fakeReading(forReader.map((c) => c.name)) ?? (await claudeInvoiceReader(checked.files, forReader));
  if (result.kind === "not_configured") return { error: "קריאת חשבוניות עוד לא הופעלה. אפשר להירשם ולבנות סל ידנית." };
  if (result.kind === "refused") return { error: "לא הצלחנו לקרוא את הקובץ. נסו צילום ברור יותר של החשבונית." };
  if (result.kind === "error") return { error: result.message };
  if (result.lines.length === 0)
    return { error: "לא מצאנו שורות מוצרים בקובץ. ודאו שכל החשבונית בתמונה, באור טוב וללא צל." };

  const summary = await guestSummary({
    lines: result.lines,
    catalog: catalog.map((c) => ({ id: c.id, name: c.name, unit: c.unit })),
    invoicesPerMonth: parsed.data.invoicesPerMonth,
    discountPct: result.discountPct,
    city: parsed.data.city,
    regionId: region.id,
  });
  // ניקוי בדיקות שפג תוקפן, בהזדמנות
  await db.guestCheck.deleteMany({ where: { expiresAt: { lt: new Date() } } });
  const check = await db.guestCheck.create({
    data: {
      ipHash: key,
      city: parsed.data.city,
      regionId: region.id,
      invoicesPerMonth: parsed.data.invoicesPerMonth,
      supplierName: result.supplierName,
      invoiceDate: result.invoiceDate,
      discountPct: result.discountPct,
      fileCount: checked.files.length,
      lines: JSON.parse(JSON.stringify(result.lines)),
      summary: JSON.parse(JSON.stringify(summary)),
      expiresAt: new Date(Date.now() + GUEST_HOURS * 3600_000),
    },
  });
  (await cookies()).set(GUEST_COOKIE, check.id, cookieOptions(GUEST_HOURS * 3600));
  redirect("/try/result");
}
