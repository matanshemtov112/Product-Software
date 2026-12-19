import { describe, expect, it } from "vitest";
import { promiseBadge, promiseFactor } from "./promises";

describe("promise answers", () => {
  it("doesn't touch the ranking under 5 answers", () => {
    expect(promiseFactor({ yes: 0, partial: 0, no: 4 })).toBe(1);
    expect(promiseFactor(undefined)).toBe(1);
  });
  it("lowers reliability by at most 10%, partial counts half", () => {
    expect(promiseFactor({ yes: 0, partial: 0, no: 5 })).toBeCloseTo(0.9);
    expect(promiseFactor({ yes: 5, partial: 0, no: 0 })).toBe(1);
    expect(promiseFactor({ yes: 2, partial: 2, no: 0 + 1 })).toBeCloseTo(1 - 0.1 * (1 - 3 / 5));
  });
  it("shows the badge from 3 answers", () => {
    expect(promiseBadge({ yes: 1, partial: 1, no: 0 })).toBeNull();
    expect(promiseBadge({ yes: 9, partial: 0, no: 1 })).toBe("9 מתוך 10 לקוחות: כן");
  });
});
