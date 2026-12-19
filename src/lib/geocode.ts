import { isNearIsrael, type Point } from "./geo";

/**
 * איתור עיר בישראל על המפה (OpenStreetMap Nominatim, שירות חינמי).
 * מחזיר null כשלא נמצא או כשהשירות לא זמין, כך שהמערכת ממשיכה לעבוד לפי האזור הכללי.
 */
// עיר שלא נמצאה (או שהשירות לא ענה) לא נבדקת שוב בכל טעינת דף, אלא רק אחרי שעה
const MISS_TTL_MS = 60 * 60 * 1000;
const misses = new Map<string, number>();

export async function geocodeCity(city: string): Promise<Point | null> {
  const q = city.trim();
  if (q.length < 2) return null;
  const missedAt = misses.get(q);
  if (missedAt && Date.now() - missedAt < MISS_TTL_MS) return null;
  const point = await lookup(q);
  if (point) misses.delete(q);
  else misses.set(q, Date.now());
  return point;
}

async function lookup(q: string): Promise<Point | null> {
  const url = new URL("https://nominatim.openstreetmap.org/search");
  url.search = new URLSearchParams({
    q,
    format: "json",
    countrycodes: "il",
    limit: "1",
    "accept-language": "he",
  }).toString();
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": "supplier-comparison-app/0.1" },
      signal: AbortSignal.timeout(5000),
      next: { revalidate: 60 * 60 * 24 * 30 },
    });
    if (!res.ok) return null;
    const [hit] = (await res.json()) as { lat: string; lon: string }[];
    if (!hit) return null;
    const point = { lat: Number(hit.lat), lng: Number(hit.lon) };
    return Number.isFinite(point.lat) && Number.isFinite(point.lng) && isNearIsrael(point) ? point : null;
  } catch {
    return null;
  }
}

export interface PlaceHit extends Point {
  label: string;
  full: string;
}

/** חיפוש עיר או כתובת בישראל, לבחירה במפה. רק דרך השרת: הדפדפן לא פונה ישירות לשירות המפות */
export async function searchPlaces(q: string, limit = 6): Promise<PlaceHit[]> {
  const url = new URL("https://nominatim.openstreetmap.org/search");
  url.search = new URLSearchParams({
    q,
    format: "json",
    countrycodes: "il",
    limit: String(limit),
    "accept-language": "he",
  }).toString();
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": "supplier-comparison-app/0.1" },
      signal: AbortSignal.timeout(6000),
      next: { revalidate: 60 * 60 * 24 * 7 },
    });
    if (!res.ok) return [];
    const hits = (await res.json()) as { display_name: string; lat: string; lon: string }[];
    return hits
      .map((h) => ({
        label: h.display_name.split(",")[0].trim(),
        full: h.display_name,
        lat: Number(h.lat),
        lng: Number(h.lon),
      }))
      .filter((h) => Number.isFinite(h.lat) && Number.isFinite(h.lng) && isNearIsrael(h));
  } catch {
    return [];
  }
}
