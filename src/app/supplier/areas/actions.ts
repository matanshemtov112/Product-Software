"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { audit } from "@/lib/audit";
import { requireRole } from "@/lib/auth/current";
import { isManager } from "@/lib/auth/team";
import { db } from "@/lib/db";
import {
  isNearIsrael,
  MAX_POLYGON_POINTS,
  MAX_RADIUS_KM,
  MIN_POLYGON_POINTS,
  MIN_RADIUS_KM,
  polygonBounds,
} from "@/lib/geo";
import { supplierForUser } from "@/lib/supplier/catalog";
import { normalizeCutoff, normalizeDays } from "@/lib/terms";
import { parseLocation } from "@/lib/location";

/** מספר העיגולים המרבי לספק: מספיק לכיסוי מדויק של כל הארץ */
const MAX_AREAS = 30;

const areasSchema = z
  .array(
    z.object({
      label: z.string().trim().min(1, "לכל אזור צריך שם").max(60, "שם האזור ארוך מדי"),
      shape: z.enum(["CIRCLE", "POLYGON"]).default("CIRCLE"),
      lat: z.number().finite(),
      lng: z.number().finite(),
      // הרדיוס נבדק רק בעיגול; באזור משורטט הוא מחושב מחדש בשרת
      radiusKm: z.number().min(0),
      polygon: z
        .array(z.tuple([z.number().finite(), z.number().finite()]))
        .min(MIN_POLYGON_POINTS, `אזור משורטט צריך לפחות ${MIN_POLYGON_POINTS} נקודות`)
        .max(MAX_POLYGON_POINTS, `אזור משורטט יכול להכיל עד ${MAX_POLYGON_POINTS} נקודות`)
        .nullish(),
      deliveryDays: z
        .string()
        .nullish()
        .transform((v) => normalizeDays((v ?? "").split(","))),
      orderCutoff: z
        .string()
        .nullish()
        .transform((v) => normalizeCutoff(v)),
      deliveryNote: z
        .string()
        .trim()
        .max(120, "הערת האספקה ארוכה מדי")
        .nullish()
        .transform((v) => v || null),
    }),
  )
  .max(MAX_AREAS, `אפשר לסמן עד ${MAX_AREAS} אזורים`)
  .transform((areas, ctx) =>
    areas.map((a) => {
      if (a.shape === "POLYGON") {
        if (!a.polygon) {
          ctx.addIssue({ code: "custom", message: "חסרות הנקודות של האזור המשורטט" });
          return { ...a, polygon: null };
        }
        // המרכז והמרחק לקודקוד הרחוק מחושבים בשרת, לא נלקחים מהדפדפן
        const bounds = polygonBounds(a.polygon.map(([lat, lng]) => ({ lat, lng })));
        return { ...a, ...bounds, radiusKm: Math.max(bounds.radiusKm, MIN_RADIUS_KM) };
      }
      if (a.radiusKm < MIN_RADIUS_KM || a.radiusKm > MAX_RADIUS_KM)
        ctx.addIssue({ code: "custom", message: `הרדיוס צריך להיות בין ${MIN_RADIUS_KM} ל-${MAX_RADIUS_KM} ק״מ` });
      return { ...a, polygon: null };
    }),
  );

export interface AreasState {
  error?: string;
  saved?: boolean;
}

/** שמירת אזורי החלוקה שהספק סימן על המפה (מחליפה את כל האזורים הקודמים) */
export async function saveDeliveryAreas(_: AreasState, form: FormData): Promise<AreasState> {
  const session = await requireRole("SUPPLIER");
  const supplier = await supplierForUser(session.userId);
  if (!(await isManager(session.userId))) return { error: "רק מנהל יכול לשנות את אזורי החלוקה" };

  let raw: unknown;
  try {
    raw = JSON.parse(String(form.get("areas") ?? "[]"));
  } catch {
    return { error: "לא הצלחנו לקרוא את האזורים. נסו שוב." };
  }
  const parsed = areasSchema.safeParse(raw);
  if (!parsed.success) {
    // הודעות שכתבנו בעברית מוצגות כמו שהן; שגיאה טכנית (נתונים משובשים) מקבלת הודעה כללית
    const message = parsed.error.issues.map((i) => i.message).find((m) => /[\u0590-\u05FF]/.test(m));
    return { error: message ?? "האזורים לא תקינים. רעננו את הדף ונסו שוב." };
  }
  if (parsed.data.some((a) => !isNearIsrael(a) || (a.polygon ?? []).some(([lat, lng]) => !isNearIsrael({ lat, lng }))))
    return { error: "אחד האזורים מחוץ לישראל" };

  await db.$transaction([
    db.deliveryArea.deleteMany({ where: { supplierId: supplier.id } }),
    db.deliveryArea.createMany({
      data: parsed.data.map((a) => ({ ...a, polygon: a.polygon ?? Prisma.DbNull, supplierId: supplier.id })),
    }),
  ]);
  await audit({
    action: "supplier.areas",
    targetType: "supplier",
    targetId: supplier.id,
    details: {
      count: parsed.data.length,
      areas: parsed.data.map((a) =>
        a.shape === "POLYGON" ? `${a.label} (משורטט, ${a.polygon?.length} נקודות)` : `${a.label} (${a.radiusKm} ק״מ)`,
      ),
    },
  });
  revalidatePath("/supplier", "layout");
  return { saved: true };
}

/** מיקום הספק (מחסן או מרכז הפצה) על המפה */
export async function saveSupplierLocation(_: AreasState, form: FormData): Promise<AreasState> {
  const session = await requireRole("SUPPLIER");
  const supplier = await supplierForUser(session.userId);
  if (!(await isManager(session.userId))) return { error: "רק מנהל יכול לשנות את מיקום הספק" };
  const location = parseLocation(form);
  if ("error" in location) return { error: location.error };
  await db.supplier.update({
    where: { id: supplier.id },
    data: { ...location.point, locationAddress: location.address },
  });
  await audit({ action: "supplier.location", targetType: "supplier", targetId: supplier.id });
  revalidatePath("/supplier", "layout");
  return { saved: true };
}
