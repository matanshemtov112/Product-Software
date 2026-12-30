import { describe, expect, it } from "vitest";
import { minimumGap } from "./minimum-gap";

describe("minimumGap", () => {
  it("finds how much is missing for the closest supplier", () => {
    const g = minimumGap(
      [
        { minOrderAgorot: 60000, productsAgorot: 160000 },
        { minOrderAgorot: 40000, productsAgorot: 120000 },
      ],
      4,
    )!;
    // 1,200/4 = 300 מול מינימום 400: חסרים 100. 1,600/4 = 400 מול 600: חסרים 200
    expect(g).toMatchObject({ count: 2, perDeliveryAgorot: 30000, minOrderAgorot: 40000, missingAgorot: 10000 });
    expect(g.lowestMinAgorot).toBe(40000);
    expect(g.highestMinAgorot).toBe(60000);
    // 1,200 בחודש עובר 400 לאספקה עד 3 אספקות
    expect(g.deliveriesThatFit).toBe(3);
  });
  it("says when even one delivery is too small", () => {
    expect(minimumGap([{ minOrderAgorot: 50000, productsAgorot: 30000 }], 2)!.deliveriesThatFit).toBeNull();
  });
  it("is empty without suppliers", () => {
    expect(minimumGap([], 4)).toBeNull();
  });
});
