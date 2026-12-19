import { describe, expect, it } from "vitest";
import { rankSuppliers, type FitInput } from "./fit";

const row = (
  id: string,
  covered: number,
  total: number,
  best: number,
  extra: Partial<FitInput["supplier"]> = {},
): FitInput => ({
  supplierId: id,
  supplierName: id,
  supplier: {
    id,
    name: id,
    minOrderAgorot: 0,
    rating: null,
    reliability: 0.9,
    delivery: { feeAgorot: 0, freeAboveAgorot: null },
    tiers: [],
    offers: [],
    ...extra,
  },
  covered,
  categories: ["ירקות"],
  totalAgorot: total,
  deliveryAgorot: 0,
  bestAlternativeAgorot: best,
  gapAgorot: total - best,
  tierName: "רגיל",
});

describe("rankSuppliers", () => {
  it("prefers a supplier that covers more of the basket when prices are close", () => {
    const ranked = rankSuppliers([row("partial", 3, 1000, 1000), row("full", 10, 6100, 5900)], 10, "BALANCED");
    expect(ranked.map((r) => r.supplierId)).toEqual(["full", "partial"]);
    expect(ranked[0].labels).toContain("הכי מתאים לסל");
    expect(ranked[0].labels).toContain("ספק אחד לכל הסל");
    expect(ranked[1].labels).toContain("הכי זול לחלק שלו");
  });

  it("lets price decide between suppliers with the same coverage under 'price first'", () => {
    const ranked = rankSuppliers(
      [row("pricey", 10, 7000, 6000, { rating: 5, reliability: 1 }), row("cheap", 10, 6000, 6000, { rating: 3 })],
      10,
      "PRICE",
    );
    expect(ranked[0].supplierId).toBe("cheap");
  });

  it("lets rating and reliability count under 'service first'", () => {
    const ranked = rankSuppliers(
      [
        row("cheap", 10, 6000, 6000, { rating: 2.5, reliability: 0.7 }),
        row("good", 10, 6200, 6000, { rating: 4.9, reliability: 0.98 }),
      ],
      10,
      "SERVICE",
    );
    expect(ranked[0].supplierId).toBe("good");
  });

  it("explains coverage, price gap, rating and delivery", () => {
    const [r] = rankSuppliers([row("a", 3, 1100, 1000)], 10, "BALANCED");
    expect(r.reasons[0]).toBe("מכסה 3 מתוך 10 מוצרים: ירקות");
    expect(r.reasons[1]).toContain("10.0%");
    expect(r.reasons.some((x) => x.includes("דירוג"))).toBe(false);
    expect(r.reasons).toContain("משלוח חינם");
  });

  it("says so when customer answers changed the order", () => {
    const bad = { yes: 0, partial: 0, no: 6 };
    const ranked = rankSuppliers(
      [row("cheap", 10, 6000, 6000, { promises: bad, reliability: 1 }), row("close", 10, 6020, 6000, { reliability: 1 })],
      10,
      "SERVICE",
    );
    expect(ranked.map((r) => r.supplierId)).toEqual(["close", "cheap"]);
    expect(ranked[1].promiseBadge).toBe("0 מתוך 6 לקוחות: כן");
    expect(ranked.every((r) => r.movedByPromises)).toBe(true);
    expect(ranked[1].reasons.join(" ")).toContain("הספק עמד במה שהבטיח");
  });

  it("doesn't let a few answers move a supplier", () => {
    const ranked = rankSuppliers(
      [row("cheap", 10, 6000, 6000, { promises: { yes: 0, partial: 0, no: 4 } }), row("close", 10, 6020, 6000)],
      10,
      "SERVICE",
    );
    expect(ranked[0].supplierId).toBe("cheap");
    expect(ranked.some((r) => r.movedByPromises)).toBe(false);
  });
});
