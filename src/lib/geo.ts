// חישובי מרחק ואזורי חלוקה על המפה. טהור, בלי גישה למסד, כדי שאפשר לבדוק בבדיקות יחידה.

export interface Point {
  lat: number;
  lng: number;
}

export interface Circle extends Point {
  radiusKm: number;
}

/** מרכז המפה כשאין עדיין אזור: מרכז הארץ, כך שכל ישראל נראית */
export const ISRAEL_CENTER: Point = { lat: 31.45, lng: 34.95 };

/** רדיוס ברירת המחדל לעיגול חדש, ותחום הרדיוס שאפשר לבחור */
export const DEFAULT_RADIUS_KM = 15;
export const MIN_RADIUS_KM = 1;
export const MAX_RADIUS_KM = 200;

const EARTH_RADIUS_KM = 6371;
const rad = (deg: number) => (deg * Math.PI) / 180;

/** מרחק בק״מ בין שתי נקודות (נוסחת האברסין) */
export function distanceKm(a: Point, b: Point) {
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** אזור חלוקה: עיגול סביב נקודה, או אזור שהספק שרטט בקווים (polygon של [lat, lng]) */
export interface DeliveryShape extends Circle {
  shape?: "CIRCLE" | "POLYGON";
  polygon?: unknown;
}

/** השדות שצריך לטעון מהמסד כדי לבדוק אם נקודה בתוך אזור */
export const SHAPE_SELECT = { lat: true, lng: true, radiusKm: true, shape: true, polygon: true } as const;

export const MIN_POLYGON_POINTS = 3;
export const MAX_POLYGON_POINTS = 100;

/** קודקודי אזור משורטט, או null אם אין מספיק נקודות תקינות */
export function polygonPoints(value: unknown): Point[] | null {
  if (!Array.isArray(value)) return null;
  const points: Point[] = [];
  for (const v of value) {
    if (!Array.isArray(v) || v.length !== 2) return null;
    const [lat, lng] = v.map(Number);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
    points.push({ lat, lng });
  }
  return points.length >= MIN_POLYGON_POINTS ? points : null;
}

/** האם נקודה בתוך מצולע (ray casting). מספיק מדויק לאזורים בגודל של עיר או מחוז */
export function insidePolygon(points: Point[], p: Point) {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const a = points[i];
    const b = points[j];
    if (a.lat > p.lat !== b.lat > p.lat && p.lng < ((b.lng - a.lng) * (p.lat - a.lat)) / (b.lat - a.lat) + a.lng) {
      inside = !inside;
    }
  }
  return inside;
}

/** מרכז הקודקודים והמרחק לקודקוד הרחוק ביותר: לתצוגה ולבחירת האזור הקטן ביותר */
export function polygonBounds(points: Point[]): Circle {
  const lat = points.reduce((s, p) => s + p.lat, 0) / points.length;
  const lng = points.reduce((s, p) => s + p.lng, 0) / points.length;
  const radiusKm = Math.max(...points.map((p) => distanceKm({ lat, lng }, p)));
  return { lat, lng, radiusKm: Math.round(radiusKm * 10) / 10 };
}

/** האם הנקודה בתוך אזור החלוקה (עיגול או אזור משורטט) */
export function insideArea(area: DeliveryShape, point: Point) {
  if (area.shape === "POLYGON") {
    const points = polygonPoints(area.polygon);
    return points ? insidePolygon(points, point) : false;
  }
  return distanceKm(area, point) <= area.radiusKm;
}

/** הנקודה בתוך לפחות אחד מהאזורים */
export function insideAny(areas: DeliveryShape[], point: Point) {
  return areas.some((a) => insideArea(a, point));
}

/** נקודה תקינה בתוך תחום ישראל והסביבה (מונע שמירה של נקודות שגויות) */
export function isNearIsrael(p: Point) {
  return p.lat >= 29 && p.lat <= 33.6 && p.lng >= 34 && p.lng <= 36;
}

/**
 * האם ספק מגיע ללקוח:
 * ספק שסימן אזורים על המפה מגיע רק לתוכם; ספק בלי אזורים על המפה מגיע לפי האזורים הכלליים (צפון, מרכז...).
 * ללקוח שעוד לא אותר על המפה בודקים לפי האזור הכללי בלבד.
 */
export function servesCustomer(
  supplier: { areas: DeliveryShape[]; regionIds: string[] },
  customer: { regionId: string; point: Point | null },
) {
  if (supplier.areas.length > 0 && customer.point) return insideAny(supplier.areas, customer.point);
  return supplier.regionIds.includes(customer.regionId);
}
