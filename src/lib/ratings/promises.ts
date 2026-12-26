/** תשובות הלקוחות לשאלה "הספק עמד במה שהבטיח?" */
export interface PromiseCounts {
  yes: number;
  partial: number;
  no: number;
}

/** מתחת לזה התשובות לא משפיעות על המיקום: לקוח כועס אחד לא מפיל ספק, וספק חדש לא נפגע */
export const MIN_PROMISE_ANSWERS = 5;
/** משקל קטן: ספק שאף לקוח לא אמר עליו "כן" מאבד עד 10% מהאמינות בחישוב */
export const PROMISE_WEIGHT = 0.1;
/** מכמה תשובות מציגים את הסיכום ליד השם */
export const SHOW_PROMISE_ANSWERS = 3;

export const promiseTotal = (p?: PromiseCounts) => (p ? p.yes + p.partial + p.no : 0);

/** מכפיל לאמינות בחישוב ההמלצות: 1 עד 5 תשובות, אחר כך 0.9 עד 1 ("חלקית" נחשבת חצי) */
export function promiseFactor(p?: PromiseCounts): number {
  const total = promiseTotal(p);
  if (!p || total < MIN_PROMISE_ANSWERS) return 1;
  const share = (p.yes + 0.5 * p.partial) / total;
  return 1 - PROMISE_WEIGHT * (1 - share);
}

/** "9 מתוך 10 לקוחות: כן", ליד שם הספק */
export function promiseBadge(p?: PromiseCounts): string | null {
  const total = promiseTotal(p);
  return p && total >= SHOW_PROMISE_ANSWERS ? `${p.yes} מתוך ${total} לקוחות: כן` : null;
}
