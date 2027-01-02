import { describe, expect, it } from "vitest";
import { marketPosition, marketSnapshotTime, nextMarketUpdate } from "./market";

describe("marketPosition", () => {
  it("hides products with fewer than five suppliers", () => {
    expect(marketPosition(1000, [900, 950, 980])).toBeNull();
    expect(marketPosition(1000, [])).toBeNull();
  });

  it("among the three cheapest: only TOP, no numbers", () => {
    expect(marketPosition(900, [1000, 1100, 1200, 1300])).toEqual({ band: "TOP" });
    expect(marketPosition(1100, [1000, 1050, 1200, 1300])).toEqual({ band: "TOP" });
    // שוויון למחיר השלישי עדיין בין הזולים
    expect(marketPosition(1100, [1000, 1050, 1100, 1300])).toEqual({ band: "TOP" });
  });

  it("bands by the cut needed to reach the average of the three cheapest", () => {
    const others = [940, 950, 960, 1500]; // ממוצע 3 הזולים: 950
    expect(marketPosition(990, others)).toEqual({ band: "NEAR" }); // ~4%
    expect(marketPosition(1050, others)).toEqual({ band: "FAR" }); // ~9.5%
    expect(marketPosition(1300, others)).toEqual({ band: "VERY_FAR" }); // ~27%
  });

  it("never exposes a market price, rank or supplier count", () => {
    const p = marketPosition(1300, [900, 950, 1000, 1500, 1600])!;
    expect(Object.keys(p)).toEqual(["band"]);
  });
});

describe("marketSnapshotTime", () => {
  it("is Sunday 00:00 Israel time (winter, UTC+2)", () => {
    // יום חמישי 24.12.2026 16:25 שעון ישראל
    expect(marketSnapshotTime(new Date("2026-12-24T14:25:00Z")).toISOString()).toBe("2026-12-19T22:00:00.000Z");
  });
  it("is Sunday 00:00 Israel time (summer, UTC+3)", () => {
    expect(marketSnapshotTime(new Date("2026-07-15T09:00:00Z")).toISOString()).toBe("2026-07-11T21:00:00.000Z");
  });
  it("on Sunday just after midnight it is that same Sunday", () => {
    expect(marketSnapshotTime(new Date("2026-12-19T22:30:00Z")).toISOString()).toBe("2026-12-19T22:00:00.000Z");
    // שבת בערב עדיין שייך לשבוע הקודם
    expect(marketSnapshotTime(new Date("2026-12-19T21:30:00Z")).toISOString()).toBe("2026-12-12T22:00:00.000Z");
  });
  it("next update is the following Sunday", () => {
    expect(nextMarketUpdate(new Date("2026-12-24T14:25:00Z")).toISOString()).toBe("2026-12-26T22:00:00.000Z");
  });
});
