import { isNearIsrael, type Point } from "@/lib/geo";

/** קריאת מיקום שנבחר במפה (lat, lng, address) מטופס, עם בדיקה שהוא בישראל */
export function parseLocation(form: FormData): { point: Point; address: string | null } | { error: string } {
  const lat = Number(form.get("lat"));
  const lng = Number(form.get("lng"));
  if (!form.get("lat") || !form.get("lng") || !Number.isFinite(lat) || !Number.isFinite(lng)) {
    return { error: "בחרו מיקום על המפה: חפשו כתובת או לחצו על המפה" };
  }
  const point = { lat: Math.round(lat * 1e6) / 1e6, lng: Math.round(lng * 1e6) / 1e6 };
  if (!isNearIsrael(point)) return { error: "המיקום שנבחר מחוץ לישראל" };
  const address =
    String(form.get("address") ?? "")
      .trim()
      .slice(0, 200) || null;
  return { point, address };
}
