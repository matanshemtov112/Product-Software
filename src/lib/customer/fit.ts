import { PREFERENCE_WEIGHTS, type Preference, type SupplierInput } from "@/lib/engine";
import { tierText } from "@/lib/supplier/tiers";
import { shekels } from "@/lib/format";
import { promiseBadge, promiseFactor } from "@/lib/ratings/promises";

/** כמה מהציון נקבע לפי כיסוי הסל; השאר לפי מחיר, דירוג ואמינות לפי העדפת הלקוח */
export const COVERAGE_WEIGHT = 0.4;

export interface FitInput {
  supplierId: string;
  supplierName: string;
  supplier: SupplierInput;
  /** מספר המוצרים מהסל שהספק מכסה */
  covered: number;
  categories: string[];
  totalAgorot: number;
  deliveryAgorot: number;
  /** החלופה הזולה ביותר לאותם מוצרים, מכל הספקים */
  bestAlternativeAgorot: number;
  gapAgorot: number;
  tierName: string;
  tierRange?: string;
  /** המדרגה הבאה של הספק, כשהיא מוזילה את המוצרים */
  nextTier?: { range: string; missingAgorot: number; savingAgorot: number };
  /** כמה מהפניות הספק עונה תוך 3 ימים, ותוך כמה זמן (נספר רק מ-3 פניות) */
  response?: { total: number; rate: number; text: string | null };
}

export interface SupplierFit extends FitInput {
  /** 0 עד 100 */
  score: number;
  labels: string[];
  reasons: string[];
  /** "9 מתוך 10 לקוחות: כן" ליד השם (מ-3 תשובות) */
  promiseBadge: string | null;
  /** המקום ברשימה שונה ממה שהיה בלי תשובות הלקוחות: אומרים את זה ללקוח במפורש */
  movedByPromises: boolean;
}

/**
 * מדרג את הספקים לפי ההתאמה לסל: כמה מהסל הם מכסים, כמה הם יקרים מהחלופה הזולה לאותם מוצרים,
 * ודירוג ואמינות, במשקלים של העדפת הלקוח. דירוג חסר נחשב ניטרלי (4).
 */
export function rankSuppliers(rows: FitInput[], lineCount: number, preference: Preference): SupplierFit[] {
  const w = PREFERENCE_WEIGHTS[preference];
  const plainScore = new Map<string, number>();
  const ranked = rows.map((r): SupplierFit => {
    const coverage = lineCount ? r.covered / lineCount : 0;
    const price = r.totalAgorot ? r.bestAlternativeAgorot / r.totalAgorot : 0;
    const rating = (r.supplier.rating ?? 4) / 5;
    // ספק שלא עונה לפניות מאבד חלק מהאמינות: עד 30% כשהוא לא עונה בכלל
    const responds = r.response && r.response.total >= 3 ? 0.7 + 0.3 * r.response.rate : 1;
    const scoreOf = (promises: number) =>
      100 *
      (COVERAGE_WEIGHT * coverage +
        (1 - COVERAGE_WEIGHT) *
          (w.price * price + w.service * rating + w.reliability * r.supplier.reliability * responds * promises));
    // תשובות "הספק עמד במה שהבטיח?" משפיעות רק מ-5 תשובות ובמשקל קטן
    const score = Math.round(scoreOf(promiseFactor(r.supplier.promises)));
    plainScore.set(r.supplierId, Math.round(scoreOf(1)));

    const reasons = [
      r.covered === lineCount
        ? "מכסה את כל הסל"
        : `מכסה ${r.covered} מתוך ${lineCount} מוצרים: ${r.categories.join(", ")}`,
      r.gapAgorot
        ? `יקר ב-${shekels(r.gapAgorot)} (${((r.gapAgorot / r.bestAlternativeAgorot) * 100).toFixed(1)}%) מהחלופה הזולה לאותם מוצרים`
        : "הכי זול לאותם מוצרים",
      ...(r.supplier.rating !== null ? [`דירוג ${r.supplier.rating.toFixed(1)} מתוך 5`] : []),
      `אמינות ${Math.round(r.supplier.reliability * 100)}%`,
      ...(r.response?.text ? [r.response.text] : []),
      r.deliveryAgorot ? `משלוחים ${shekels(r.deliveryAgorot)} בחודש` : "משלוח חינם",
      `מדרגת מחיר: ${tierText(r.tierName, r.tierRange)}`,
      ...(r.nextTier
        ? [
            `קנייה של עוד ${shekels(r.nextTier.missingAgorot)} בחודש אצל הספק מעבירה למדרגה ${r.nextTier.range}, והמוצרים האלה יוזלו ב-${shekels(r.nextTier.savingAgorot)} בחודש`,
          ]
        : []),
    ];
    return {
      ...r,
      score,
      labels: [],
      reasons,
      promiseBadge: promiseBadge(r.supplier.promises),
      movedByPromises: false,
    };
  });
  ranked.sort((a, b) => b.score - a.score || a.totalAgorot - b.totalAgorot);
  const plain = [...ranked].sort(
    (a, b) => plainScore.get(b.supplierId)! - plainScore.get(a.supplierId)! || a.totalAgorot - b.totalAgorot,
  );
  ranked.forEach((r, i) => {
    if (plain[i].supplierId === r.supplierId) return;
    r.movedByPromises = true;
    r.reasons.push(
      r.supplier.promises && promiseFactor(r.supplier.promises) < 1
        ? `המיקום הושפע מתשובות לקוחות לשאלה "הספק עמד במה שהבטיח?" (${r.promiseBadge})`
        : "המיקום השתנה כי תשובות לקוחות על ספק אחר השפיעו על הסדר",
    );
  });

  if (ranked[0]) ranked[0].labels.push("הכי מתאים לסל");
  const full = ranked.filter((r) => r.covered === lineCount);
  if (full.length) full.reduce((a, b) => (b.totalAgorot < a.totalAgorot ? b : a)).labels.push("ספק אחד לכל הסל");
  for (const r of ranked) if (r.gapAgorot === 0 && r.covered > 0) r.labels.push("הכי זול לחלק שלו");
  return ranked;
}

/** הפרש קטן בין ספקים: עד ₪200 בחודש מעל החלופה הזולה לאותם מוצרים */
export const CLOSE_GAP_AGOROT = 20_000;
export const SHOWN_SUPPLIERS = 3;

/**
 * אילו ספקים מציגים זה לצד זה: שלושת המתאימים ביותר, וכשיותר משלושה ספקים קרובים במחיר
 * (עד ₪200 מהחלופה הזולה לאותם מוצרים) מציגים את כולם. השאר נשארים מתחת ל"עוד ספקים".
 */
export function suppliersToShow<T extends { gapAgorot: number }>(ranked: T[]): { shown: T[]; more: T[] } {
  const close = ranked.filter((r) => r.gapAgorot <= CLOSE_GAP_AGOROT);
  const showAllClose = close.length > SHOWN_SUPPLIERS;
  const shown = ranked.filter((r, i) => i < SHOWN_SUPPLIERS || (showAllClose && r.gapAgorot <= CLOSE_GAP_AGOROT));
  return { shown, more: ranked.filter((r) => !shown.includes(r)) };
}
