import { describe, expect, it } from "vitest";
import { commonCartonSize, fromBaseQuantity, parseQuantityUnit, toBaseQuantity } from "./quantity-unit";

describe("quantity unit", () => {
  it("converts cartons and pallets to base units", () => {
    expect(toBaseQuantity(4, "BASE", null)).toBe(4);
    expect(toBaseQuantity(3, "CARTON", 12)).toBe(36);
    expect(toBaseQuantity(1.5, "PALLET", 480)).toBe(720);
    expect(toBaseQuantity(4, "ITEM", 2.5)).toBe(10);
  });
  it("refuses a carton without a size", () => {
    expect(toBaseQuantity(3, "CARTON", null)).toBeNull();
    expect(toBaseQuantity(3, "PALLET", 0)).toBeNull();
    expect(toBaseQuantity(0, "BASE", null)).toBeNull();
  });
  it("restores the number the customer typed", () => {
    expect(fromBaseQuantity(36, "CARTON", 12)).toBe(3);
    expect(fromBaseQuantity(10, "BASE", null)).toBe(10);
  });
  it("parses unknown units as base", () => {
    expect(parseQuantityUnit("PALLET")).toBe("PALLET");
    expect(parseQuantityUnit("x")).toBe("BASE");
  });
  it("picks the most common fixed carton size", () => {
    expect(
      commonCartonSize([
        { packType: "CARTON", packSize: 12 },
        { packType: "CARTON", packSize: 6 },
        { packType: "CARTON", packSize: 12 },
        { packType: "SACK", packSize: 25 },
        { packType: "CARTON", packSize: 9, packSizeMax: 11 },
      ]),
    ).toBe(12);
    expect(commonCartonSize([{ packType: "UNIT", packSize: 1 }])).toBeUndefined();
  });
});
