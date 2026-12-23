import { audit } from "@/lib/audit";
import { lookupCompany, namesMatch } from "@/lib/company-registry";
import { db } from "@/lib/db";

/**
 * אימות מסעדה: חברה בע״מ נבדקת אוטומטית מול רשם החברות; עוסק מורשה (או חברה שלא אומתה כך) מעלה תעודה
 * שצוות הפלטפורמה מאשר. מסעדה שלא אומתה ממשיכה לעבוד כרגיל; הספק רואה "עסק מאומת" או "טרם אומת".
 */

export type CustomerVerificationState = "VERIFIED" | "PENDING" | "REJECTED" | "UNVERIFIED";

export function customerVerificationState(c: {
  verifiedAt: Date | null;
  document?: { status: "PENDING" | "APPROVED" | "REJECTED" } | null;
}): CustomerVerificationState {
  if (c.verifiedAt) return "VERIFIED";
  if (c.document?.status === "PENDING") return "PENDING";
  if (c.document?.status === "REJECTED") return "REJECTED";
  return "UNVERIFIED";
}

export const VERIFIED_BY_LABEL: Record<string, string> = {
  REGISTRY: "לפי רשם החברות",
  DOCUMENT: "לפי תעודה שאושרה",
  ADMIN: "אושר ידנית",
};

/** בודק את הח.פ. ברשם החברות ושומר את התוצאה. חברה פעילה ששמה תואם מאומתת; לא נמצאה או לא פעילה מסומנת לבדיקה */
export async function checkCustomerRegistry(customerId: string, now = new Date()) {
  const c = await db.customer.findUnique({
    where: { id: customerId },
    select: { companyNumber: true, businessName: true, verifiedAt: true, suspectAt: true },
  });
  if (!c?.companyNumber) return null;
  const r = await lookupCompany(c.companyNumber);
  if (r.kind === "NOT_COMPANY" || r.kind === "UNAVAILABLE") {
    // עוסק מורשה, או שהמאגר לא ענה: לא משנים כלום, ואפשר לבדוק שוב מהאדמין
    return r;
  }
  if (r.kind === "NOT_FOUND") {
    await db.customer.update({
      where: { id: customerId },
      data: {
        registryName: null,
        registryStatus: "לא נמצאה ברשם החברות",
        registryActive: false,
        registryCheckedAt: now,
        ...(c.suspectAt ? {} : { suspectReason: "הח.פ. לא נמצא ברשם החברות", suspectAt: now }),
      },
    });
    return r;
  }
  const match = r.active && namesMatch(r.name, c.businessName);
  await db.customer.update({
    where: { id: customerId },
    data: {
      registryName: r.name || null,
      registryStatus: r.status || null,
      registryActive: r.active,
      registryCheckedAt: now,
      ...(match && !c.verifiedAt ? { verifiedAt: now, verifiedBy: "REGISTRY" } : {}),
      ...(!r.active && !c.suspectAt
        ? { suspectReason: `החברה ברשם החברות במצב "${r.status || "לא פעילה"}"`, suspectAt: now }
        : {}),
    },
  });
  if (match && !c.verifiedAt) {
    await audit({
      action: "business.verified",
      // רץ ברקע (after), בלי בקשה ובלי עוגיות, אז לא מחפשים משתמש מחובר
      actor: "בדיקה אוטומטית",
      targetType: "customer",
      targetId: customerId,
      details: { by: "רשם החברות", name: r.name },
    });
  }
  return r;
}

/** אחרי הרשמה או השלמת ח.פ.: בדיקה ברקע, בלי לעכב את המשתמש ובלי להפיל את הבקשה */
export async function checkCustomerRegistrySafe(customerId: string) {
  try {
    await checkCustomerRegistry(customerId);
  } catch (e) {
    console.error("company registry check failed", e);
  }
}
