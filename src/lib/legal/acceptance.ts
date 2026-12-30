import type { LegalDocument, Role } from "@prisma/client";
import { headers } from "next/headers";
import { clientIp } from "@/lib/audit";
import { db } from "@/lib/db";
import { LEGAL_DOCS, missingDocs, requiredDocs } from "./documents";

/** שומר את האישור של כל מסמך בגרסה הנוכחית, עם הזמן, כתובת ה-IP והדפדפן (הוכחה להסכמה) */
export async function recordAcceptance(
  user: { id: string; customerId: string | null; supplierId: string | null },
  docs: LegalDocument[],
  method: "register" | "gate",
) {
  if (docs.length === 0) return;
  const ip = await clientIp();
  let userAgent: string | null = null;
  try {
    userAgent = (await headers()).get("user-agent")?.slice(0, 400) ?? null;
  } catch {
    // מחוץ לבקשה (סקריפטים ובדיקות)
  }
  await db.termsAcceptance.createMany({
    data: docs.map((document) => ({
      userId: user.id,
      customerId: user.customerId,
      supplierId: user.supplierId,
      document,
      version: LEGAL_DOCS[document].version,
      ip,
      userAgent,
      method,
    })),
  });
}

/** המסמכים שהמשתמש עוד צריך לאשר (חדש, נוסף לצוות או שהנוסח עודכן) */
export async function pendingDocs(user: { id: string; role: Role; isManager: boolean }) {
  const required = requiredDocs(user.role, user.isManager);
  if (required.length === 0) return [];
  const accepted = await db.termsAcceptance.findMany({
    where: { userId: user.id, document: { in: required } },
    select: { document: true, version: true },
  });
  return missingDocs(accepted, required);
}
