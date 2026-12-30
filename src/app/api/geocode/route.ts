import { getSession } from "@/lib/auth/current";
import { searchPlaces } from "@/lib/geocode";
import { LIMITS, rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

/** חיפוש עיר או כתובת למפה (אזורי חלוקה, מיקום העסק). רק למשתמשים מחוברים, עם הגבלת קצב */
export async function GET(request: Request) {
  const session = await getSession();
  if (!session) return Response.json({ error: "צריך להתחבר" }, { status: 401 });
  const q = (new URL(request.url).searchParams.get("q") ?? "").trim().slice(0, 120);
  if (q.length < 2) return Response.json({ hits: [] });
  if (!(await rateLimit.hit(`geocode:${session.userId}`, LIMITS.geocode))) {
    return Response.json({ error: "יותר מדי חיפושים. נסו שוב בעוד כמה דקות." }, { status: 429 });
  }
  return Response.json({ hits: await searchPlaces(q) });
}
