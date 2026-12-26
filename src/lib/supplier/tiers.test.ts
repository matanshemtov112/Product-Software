import { describe, expect, it } from "vitest";
import { isRangeName, parseTiers, tierRangeFor, tierRangeLabel } from "./tiers";

describe("parseTiers", () => {
  it("sorts tiers by threshold and converts to agorot", () => {
    const r = parseTiers([
      { id: "a", name: "רגיל", min: "0" },
      { id: "", name: "היקף גבוה", min: "100,000" },
      { id: "b", name: "עסקי", min: "₪20000" },
    ]);
    expect(r).toEqual({
      ok: true,
      tiers: [
        { id: "a", name: "עד ₪20,000", minMonthlyAgorot: 0 },
        { id: "b", name: "עסקי", minMonthlyAgorot: 2_000_000 },
        { id: null, name: "היקף גבוה", minMonthlyAgorot: 10_000_000 },
      ],
    });
  });

  it("rejects a missing zero tier, duplicate thresholds and empty names", () => {
    expect(parseTiers([{ id: "", name: "עסקי", min: "5000" }])).toMatchObject({ ok: false });
    expect(
      parseTiers([
        { id: "", name: "רגיל", min: "0" },
        { id: "", name: "עסקי", min: "0" },
      ]),
    ).toMatchObject({ ok: false, error: "לשתי מדרגות יש אותו סכום התחלה" });
    expect(parseTiers([{ id: "", name: "א", min: "0" }])).toMatchObject({ ok: false });
    expect(parseTiers([])).toMatchObject({ ok: false });
  });
});

describe("tier ranges", () => {
  it("labels each tier by the range it covers", () => {
    const starts = [0, 5_000, 10_000, 50_000];
    expect(starts.map((_, i) => tierRangeLabel(starts, i))).toEqual([
      "עד ₪5,000",
      "₪5,000–10,000",
      "₪10,000–50,000",
      "מעל ₪50,000",
    ]);
    expect(tierRangeLabel([0], 0)).toBe("כל היקף");
    expect(
      tierRangeFor(
        [
          { id: "b", minMonthlyAgorot: 3_000_000 },
          { id: "a", minMonthlyAgorot: 0 },
        ],
        "b",
      ),
    ).toBe("מעל ₪30,000");
  });

  it("names unnamed tiers by range and renames them when thresholds move", () => {
    const r = parseTiers([
      { id: "a", name: "", min: "0" },
      { id: "b", name: "₪5,000–10,000", min: "30000" },
      { id: "", name: "לקוחות גדולים", min: "50000" },
    ]);
    expect(r).toMatchObject({
      ok: true,
      tiers: [{ name: "עד ₪30,000" }, { name: "₪30,000–50,000" }, { name: "לקוחות גדולים" }],
    });
    expect(isRangeName("רגיל")).toBe(true);
    expect(isRangeName("עסקי")).toBe(false);
    expect(isRangeName("מעל ₪50,000")).toBe(true);
  });
});
