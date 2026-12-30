import { getSession } from "@/lib/auth/current";
import { db } from "@/lib/db";
import { recordLeadEvent } from "@/lib/leads";

const KIND = {
  call: "SUPPLIER_CALL",
  whatsapp: "SUPPLIER_WHATSAPP",
  email: "SUPPLIER_EMAIL",
} as const;

/**
 * הספק לחץ על הטלפון / הוואטסאפ / האימייל של העסק בפנייה (נשלח ב-sendBeacon, והקישור ממשיך כרגיל).
 * נרשם רק לספק שהפנייה שלו; כל לחיצה נספרת, והראשונה נשמרת בפנייה (supplierContactedAt).
 */
export async function POST(req: Request) {
  // בקשה מאתר אחר לא נספרת
  const origin = req.headers.get("origin");
  if (origin && origin !== new URL(req.url).origin) return new Response(null, { status: 403 });
  const session = await getSession();
  if (!session || session.role !== "SUPPLIER") return new Response(null, { status: 401 });
  let body: { inquiryId?: unknown; via?: unknown };
  try {
    body = JSON.parse(await req.text());
  } catch {
    return new Response(null, { status: 400 });
  }
  const inquiryId = typeof body.inquiryId === "string" ? body.inquiryId : "";
  const kind = typeof body.via === "string" && body.via in KIND ? KIND[body.via as keyof typeof KIND] : null;
  if (!inquiryId || !kind) return new Response(null, { status: 400 });
  const user = await db.user.findUnique({ where: { id: session.userId }, select: { supplierId: true } });
  if (!user?.supplierId) return new Response(null, { status: 401 });
  const inquiry = await db.negotiationRequest.findFirst({
    where: { id: inquiryId, supplierId: user.supplierId },
    select: { customerId: true, basketId: true },
  });
  if (!inquiry) return new Response(null, { status: 404 });
  await recordLeadEvent({
    kind,
    supplierId: user.supplierId,
    customerId: inquiry.customerId,
    inquiryId,
    basketId: inquiry.basketId,
  });
  return new Response(null, { status: 204 });
}
