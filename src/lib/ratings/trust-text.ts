import type { ResponseStats } from "@/lib/inquiry-deadlines";

/** מה שמחושב אוטומטית על כל ספק ממה שכבר קרה במערכת */
export interface TrustData {
  /** זמן ושיעור תגובה לפניות (90 יום) */
  response?: ResponseStats;
  /** תשובות לשאלה "הספק עמד במה שהבטיח?" (שנה אחרונה) */
  promises: { yes: number; partial: number; no: number };
  /** לקוחות עם מחיר מובטח (180 יום), וכמה מהם בלי חריגה מהמחיר */
  guarantees: { customers: number; kept: number };
  /** דיווחים על חיוב גבוה מהמחיר שצוות הפלטפורמה אישר (90 יום) */
  confirmedViolations: number;
}

export interface TrustLine {
  tone: "good" | "warn" | "neutral";
  text: string;
}

/** מתחת לזה לא מציגים אחוזים: מעט מדי מקרים */
export const MIN_CASES = 3;

const pct = (part: number, total: number) => Math.round((part / total) * 100);

function responseLine(s: ResponseStats | undefined): TrustLine | null {
  if (!s || s.total < MIN_CASES) return null;
  const rate = pct(s.rate * s.total, s.total);
  const time =
    s.medianHours === null
      ? null
      : s.medianHours < 1
        ? "פחות משעה"
        : s.medianHours < 48
          ? `${Math.round(s.medianHours)} שעות`
          : `${Math.round(s.medianHours / 24)} ימים`;
  return {
    tone: rate >= 80 ? "good" : rate >= 50 ? "neutral" : "warn",
    text: `${time ? `עונה בדרך כלל תוך ${time} · ` : ""}ענה ל-${rate}% מהפניות`,
  };
}

/**
 * השורות שלקוח רואה על ספק: רק עובדות שנמדדו, בלי כוכבים ובלי ביקורות.
 * כשאין מספיק מקרים כותבים את זה במפורש במקום להציג אחוז מטעה.
 */
export function trustLines(d: TrustData): TrustLine[] {
  const lines: TrustLine[] = [];
  const response = responseLine(d.response);
  if (response) lines.push(response);

  const answered = d.promises.yes + d.promises.partial + d.promises.no;
  if (answered >= MIN_CASES) {
    const share = pct(d.promises.yes, answered);
    lines.push({
      tone: share >= 80 ? "good" : share >= 50 ? "neutral" : "warn",
      text: `${d.promises.yes} מתוך ${answered} לקוחות אמרו שהספק עמד במה שהבטיח${d.promises.partial ? ` (${d.promises.partial} אמרו "חלקית")` : ""}`,
    });
  }

  if (d.guarantees.customers >= MIN_CASES) {
    const share = pct(d.guarantees.kept, d.guarantees.customers);
    lines.push({
      tone: share >= 90 ? "good" : share >= 70 ? "neutral" : "warn",
      text: `שמר על המחיר שהובטח אצל ${d.guarantees.kept} מתוך ${d.guarantees.customers} לקוחות`,
    });
  }

  lines.push(
    d.confirmedViolations > 0
      ? {
          tone: "warn",
          text: `${d.confirmedViolations === 1 ? "דיווח מאושר אחד" : `${d.confirmedViolations} דיווחים מאושרים`} על חיוב גבוה מהמחיר ב-90 הימים האחרונים`,
        }
      : { tone: "good", text: "אין דיווחים מאושרים על חיוב גבוה מהמחיר" },
  );

  if (lines.length === 1)
    lines.unshift({
      tone: "neutral",
      text: "ספק חדש יחסית: עוד אין מספיק פניות והזמנות למדוד",
    });
  return lines;
}
