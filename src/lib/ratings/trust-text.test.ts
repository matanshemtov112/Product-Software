import { describe, expect, it } from "vitest";
import { trustLines, type TrustData } from "./trust-text";

const base: TrustData = {
  promises: { yes: 0, partial: 0, no: 0 },
  guarantees: { customers: 0, kept: 0 },
  confirmedViolations: 0,
};

describe("trustLines", () => {
  it("says a new supplier has no data yet, and no confirmed overcharges", () => {
    const lines = trustLines(base).map((l) => l.text);
    expect(lines[0]).toContain("ספק חדש");
    expect(lines).toContain("אין דיווחים מאושרים על חיוב גבוה מהמחיר");
  });

  it("hides percentages under 3 cases", () => {
    const lines = trustLines({
      ...base,
      response: { total: 2, rate: 1, medianHours: 2 },
      promises: { yes: 2, partial: 0, no: 0 },
      guarantees: { customers: 2, kept: 2 },
    });
    expect(lines.some((l) => l.text.includes("%"))).toBe(false);
    expect(lines.some((l) => l.text.includes("עמד במה שהבטיח"))).toBe(false);
  });

  it("shows measured signals with tone", () => {
    const lines = trustLines({
      response: { total: 10, rate: 0.9, medianHours: 5 },
      promises: { yes: 3, partial: 1, no: 1 },
      guarantees: { customers: 4, kept: 4 },
      confirmedViolations: 2,
    });
    expect(lines.map((l) => l.text)).toEqual([
      "עונה בדרך כלל תוך 5 שעות · ענה ל-90% מהפניות",
      '3 מתוך 5 לקוחות אמרו שהספק עמד במה שהבטיח (1 אמרו "חלקית")',
      "שמר על המחיר שהובטח אצל 4 מתוך 4 לקוחות",
      "2 דיווחים מאושרים על חיוב גבוה מהמחיר ב-90 הימים האחרונים",
    ]);
    expect(lines.map((l) => l.tone)).toEqual(["good", "neutral", "good", "warn"]);
  });
});
