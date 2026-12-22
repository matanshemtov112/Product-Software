import { getSession, isVerifiedAdmin } from "@/lib/auth/current";
import { db } from "@/lib/db";

// תעודת עוסק של מסעדה: רק מנהל העסק עצמו וצוות הפלטפורמה (עם אימות דו-שלבי) יכולים לפתוח אותה
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getSession();
  if (!session) return new Response("Unauthorized", { status: 401 });
  const doc = await db.customerDocument.findUnique({ where: { id } });
  if (!doc) return new Response("Not found", { status: 404 });
  if (!(await isVerifiedAdmin(session))) {
    const user = await db.user.findUnique({
      where: { id: session.userId },
      select: { customerId: true, teamRole: true },
    });
    if (session.role !== "CUSTOMER" || user?.customerId !== doc.customerId || user.teamRole !== "MANAGER") {
      return new Response("Not found", { status: 404 });
    }
  }
  return new Response(new Uint8Array(doc.data), {
    headers: {
      "Content-Type": doc.contentType,
      "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(doc.fileName)}`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
