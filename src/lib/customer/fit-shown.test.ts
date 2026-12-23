import { describe, expect, it } from "vitest";
import { suppliersToShow } from "./fit";

const s = (id: string, gap: number) => ({ id, gapAgorot: gap });

describe("suppliersToShow", () => {
  it("shows the top 3 when few suppliers are close", () => {
    const r = suppliersToShow([s("a", 0), s("b", 5000), s("c", 90000), s("d", 10000), s("e", 200000)]);
    expect(r.shown.map((x) => x.id)).toEqual(["a", "b", "c"]);
    expect(r.more.map((x) => x.id)).toEqual(["d", "e"]);
  });
  it("shows every supplier within ₪200 when more than 3 are close", () => {
    const r = suppliersToShow([s("a", 0), s("b", 5000), s("c", 20000), s("d", 15000), s("e", 19999), s("f", 30000)]);
    expect(r.shown.map((x) => x.id)).toEqual(["a", "b", "c", "d", "e"]);
    expect(r.more.map((x) => x.id)).toEqual(["f"]);
  });
  it("keeps a top-3 supplier even when it is not close", () => {
    const r = suppliersToShow([s("a", 0), s("b", 50000), s("c", 0), s("d", 0), s("e", 0)]);
    expect(r.shown.map((x) => x.id)).toEqual(["a", "b", "c", "d", "e"]);
  });
});
