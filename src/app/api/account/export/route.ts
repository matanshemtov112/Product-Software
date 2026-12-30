import { NextResponse } from "next/server";
import { audit } from "@/lib/audit";
import { getSession } from "@/lib/auth/current";
import { buildDataExport } from "@/lib/privacy/export";
import { limitMessage, overLimit } from "@/lib/rate-limit-guard";

/** הורדת כל המידע של המשתמש והעסק שלו כקובץ JSON (זכות העיון בחוק הגנת הפרטיות) */
export async function GET() {
  const session = await getSession();
  if (!session) return new NextResponse("Not found", { status: 404 });
  if (await overLimit("dataExports", session.userId, { userId: session.userId })) {
    return new NextResponse(limitMessage("dataExports"), {
      status: 429,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }
  const data = await buildDataExport(session.userId);
  await audit({ action: "data.exported", userId: session.userId, actor: session.name, targetType: "user" });
  const day = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Jerusalem" });
  return new NextResponse(JSON.stringify(data, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="my-data-${day}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
