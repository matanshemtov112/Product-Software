import { describe, expect, it } from "vitest";
import { basketLimitReached, MAX_SUPPLIERS_PER_BASKET } from "./profile";

describe("basket inquiry limit", () => {
  it("allows up to 3 suppliers per basket, and resending to one already contacted", () => {
    expect(MAX_SUPPLIERS_PER_BASKET).toBe(3);
    expect(basketLimitReached(new Set(["a", "b"]), "c")).toBe(false);
    expect(basketLimitReached(new Set(["a", "b", "c"]), "d")).toBe(true);
    expect(basketLimitReached(new Set(["a", "b", "c"]), "b")).toBe(false);
  });
});
