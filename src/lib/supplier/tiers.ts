import { VOLUME_RANGES } from "@/lib/customer/volume";

export const MAX_TIERS = 6;

/** הספים שהספק בוחר מהם: אותם טווחי היקף חודשי שהלקוח בוחר בסל, כדי ששני הצדדים ידברו באותם מספרים */
export const TIER_STARTS: number[] = VOLUME_RANGES.map((r) => r.min);

/** מדרגות מוכנות בלחיצה: עד 5,000, 5,000–10,000, 10,000–30,000, 30,000–50,000, 50,000 ומעלה */
export const PRESET_TIER_STARTS = [0, 5_000, 10_000, 30_000, 50_000];

const nis = (shekels: number) => `₪${shekels.toLocaleString("he-IL")}`;

/**
 * הטווח של מדרגה לפי הספים של כל המדרגות (בשקלים, ממוינים): "עד ₪5,000", "₪5,000–10,000", "מעל ₪50,000".
 * מדרגה יחידה: "כל היקף".
 */
export function tierRangeLabel(startsShekels: number[], index: number): string {
  const from = startsShekels[index];
  const to = startsShekels[index + 1];
  if (startsShekels.length <= 1) return "כל היקף";
  if (index === 0) return `עד ${nis(to)}`;
  if (to === undefined) return `מעל ${nis(from)}`;
  return `${nis(from)}–${to.toLocaleString("he-IL")}`;
}

/** שם ריק, "רגיל" (ברירת המחדל הישנה) או שם שנוצר מטווח (למשל "₪5,000–10,000"): מתעדכן לפי הספים */
export function isRangeName(name: string): boolean {
  const n = name.trim();
  return n === "" || n === "רגיל" || n === "כל היקף" || /^(עד |מעל )?₪[\d,]+(–[\d,]+)?$/.test(n);
}

/** איך המדרגה מוצגת ללקוח: "קנייה של ₪5,000–10,000 בחודש", ועם השם כשהספק נתן שם משלו */
export function tierText(name: string, range?: string): string {
  if (!range || range === "כל היקף") return name;
  const own = isRangeName(name) ? "" : ` (${name})`;
  return `קנייה של ${range} בחודש${own}`;
}

/** אותו טווח, לפי מדרגות שמורות באגורות */
export function tierRangeFor(tiers: { id: string; minMonthlyAgorot: number }[], tierId: string): string {
  const sorted = [...tiers].sort((a, b) => a.minMonthlyAgorot - b.minMonthlyAgorot);
  const i = sorted.findIndex((t) => t.id === tierId);
  if (i < 0) return "";
  return tierRangeLabel(
    sorted.map((t) => t.minMonthlyAgorot / 100),
    i,
  );
}

export interface TierInput {
  /** מזהה מדרגה קיימת; ריק למדרגה חדשה */
  id: string;
  /** שם לבחירת הספק; ריק = הטווח עצמו, למשל "₪5,000–10,000" */
  name: string;
  /** מאיזה היקף רכש חודשי המדרגה חלה, בשקלים ללא מע״מ, כפי שהוקלד */
  min: string;
}

export interface TierRow {
  id: string | null;
  name: string;
  minMonthlyAgorot: number;
}

/**
 * בודק את המדרגות שהספק הגדיר: הראשונה מתחילה מ-0 והספים שונים זה מזה.
 * מחזיר אותן ממוינות לפי הסף; מדרגה בלי שם מקבלת את הטווח שלה כשם.
 */
export function parseTiers(inputs: TierInput[]): { ok: true; tiers: TierRow[] } | { ok: false; error: string } {
  if (inputs.length === 0) return { ok: false, error: "צריך לפחות מדרגה אחת" };
  if (inputs.length > MAX_TIERS) return { ok: false, error: `אפשר עד ${MAX_TIERS} מדרגות` };
  const tiers: TierRow[] = [];
  for (const [i, t] of inputs.entries()) {
    const name = t.name.trim();
    if (name.length === 1 || name.length > 30) return { ok: false, error: `שם המדרגה ${i + 1} צריך להיות קצר (2–30 תווים) או ריק` };
    const raw = t.min.replace(/[₪,\s]/g, "");
    const min = raw === "" && i === 0 ? 0 : Number(raw);
    if (!Number.isFinite(min) || min < 0 || !Number.isInteger(min))
      return { ok: false, error: `נא למלא סכום שלם בשקלים למדרגה "${name}"` };
    tiers.push({ id: t.id || null, name, minMonthlyAgorot: min * 100 });
  }
  tiers.sort((a, b) => a.minMonthlyAgorot - b.minMonthlyAgorot);
  if (tiers[0].minMonthlyAgorot !== 0) return { ok: false, error: "המדרגה הראשונה צריכה להתחיל מ-₪0" };
  for (let i = 1; i < tiers.length; i++)
    if (tiers[i].minMonthlyAgorot === tiers[i - 1].minMonthlyAgorot)
      return { ok: false, error: "לשתי מדרגות יש אותו סכום התחלה" };
  // מדרגה בלי שם נקראת לפי הטווח שלה
  const starts = tiers.map((t) => t.minMonthlyAgorot / 100);
  const named = tiers.map((t, i) => ({ ...t, name: isRangeName(t.name) ? tierRangeLabel(starts, i) : t.name }));
  return { ok: true, tiers: named };
}
