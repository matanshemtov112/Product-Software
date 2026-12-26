import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

/**
 * בדיקת זמינות לשירות ניטור חיצוני (למשל UptimeRobot או Better Stack, בחינם):
 * מחזיר 200 כשהאתר והמסד עובדים, ו-503 כשלא. בלי מידע פנימי בתשובה.
 */
export async function GET() {
  try {
    await db.$queryRaw`SELECT 1`;
    return Response.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ ok: false }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
