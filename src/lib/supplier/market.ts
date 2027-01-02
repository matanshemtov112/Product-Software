/**
 * מיקום הספק מול השוק, לכל מוצר שלו (החלטה מ-2026-12-24, אחרי שיחה על דיני תחרות).
 *
 * העמוד דוחף רק להוזלה, ולא מגלה לספק מחיר של מתחרה:
 * - ספק שנמצא בין 3 הזולים רואה רק "אתם בין הזולים", בלי מספר. כך ספק זול לא לומד שאפשר להעלות מחיר.
 * - ספק יקר יותר רואה רק מדרגה גסה של המרחק מהממוצע של 3 הזולים: קרוב (עד 5%), רחוק (5%-15%), רחוק מאוד (מעל 15%).
 *   ההשוואה היא לממוצע של כמה ספקים ולא למחיר של ספק אחד, כך שגם המדרגה לא מגלה מחיר של מתחרה מסוים.
 * - אין מחיר שוק, אין חציון, אין מקום בדירוג ואין מספר ספקים.
 * - מוצר שמוכרים פחות מ-5 ספקים לא מדורג, כי אז קל לנחש מי מעליך.
 * - החישוב נעשה על המחירים של תחילת השבוע (יום ראשון 00:00), כך ששינוי מחיר לא משנה את התוצאה עד השבוע הבא,
 *   וגישוש של אחוז אחרי אחוז לוקח שבוע לכל ניסיון.
 */

export const MIN_SUPPLIERS = 5;
/** כמה ספקים נחשבים "הזולים" */
export const TOP_CHEAPEST = 3;
/** גבולות המדרגות: כמה אחוז צריך להוריד כדי להיכנס לזולים */
export const NEAR_GAP = 0.05;
export const FAR_GAP = 0.15;

export type MarketBand = "TOP" | "NEAR" | "FAR" | "VERY_FAR";

export const MARKET_BANDS: MarketBand[] = ["TOP", "NEAR", "FAR", "VERY_FAR"];

export const MARKET_BAND_LABEL: Record<MarketBand, string> = {
  TOP: "אתם בין הזולים",
  NEAR: "קרוב לזולים",
  FAR: "רחוק מהזולים",
  VERY_FAR: "רחוק מאוד מהזולים",
};

export const MARKET_BAND_HINT: Record<MarketBand, string> = {
  TOP: "המחיר שלכם בין 3 הזולים באזור.",
  NEAR: "הורדה של עד 5% תביא אתכם לרמת המחיר של 3 הזולים.",
  FAR: "צריך להוריד בין 5% ל-15% כדי להגיע לרמת המחיר של 3 הזולים.",
  VERY_FAR: "צריך להוריד יותר מ-15% כדי להגיע לרמת המחיר של 3 הזולים.",
};

export interface MarketPosition {
  band: MarketBand;
}

export function marketPosition(ownAgorot: number, othersAgorot: number[]): MarketPosition | null {
  if (othersAgorot.length + 1 < MIN_SUPPLIERS) return null;
  const cheaper = othersAgorot.filter((p) => p < ownAgorot).length;
  if (cheaper < TOP_CHEAPEST) return { band: "TOP" };
  // היעד הוא הממוצע של 3 הזולים מבין האחרים, ולא מחיר של ספק אחד (דיני תחרות: מידע מצרפי בלבד)
  const cheapest = [...othersAgorot].sort((a, b) => a - b).slice(0, TOP_CHEAPEST);
  const target = cheapest.reduce((s, p) => s + p, 0) / cheapest.length;
  const cut = (ownAgorot - target) / ownAgorot;
  return { band: cut <= NEAR_GAP ? "NEAR" : cut <= FAR_GAP ? "FAR" : "VERY_FAR" };
}

const DAY = 24 * 3600_000;

/** תחילת השבוע הנוכחי בישראל: יום ראשון 00:00, שעון ישראל */
export function marketSnapshotTime(now: Date): Date {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Jerusalem",
    year: "numeric",
    month: "numeric",
    day: "numeric",
    weekday: "short",
  }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)!.value;
  const weekday = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(get("weekday"));
  const sundayUtcNoon = Date.UTC(+get("year"), +get("month") - 1, +get("day") - weekday, 12);
  // ההפרש בין שעון ישראל ל-UTC באותו יום (שעון חורף או קיץ)
  const offsetText = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Jerusalem", timeZoneName: "shortOffset" })
    .formatToParts(new Date(sundayUtcNoon))
    .find((p) => p.type === "timeZoneName")!.value;
  const offsetHours = Number(offsetText.replace("GMT", "") || 0);
  return new Date(sundayUtcNoon - 12 * 3600_000 - offsetHours * 3600_000);
}

/** מתי החישוב הבא: יום ראשון הבא, 00:00 שעון ישראל */
export function nextMarketUpdate(now: Date): Date {
  return marketSnapshotTime(new Date(marketSnapshotTime(now).getTime() + 8 * DAY));
}
