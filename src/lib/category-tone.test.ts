import { describe, expect, it } from "vitest";
import { categoryTone } from "./category-tone";

describe("categoryTone", () => {
  it("maps known categories", () => {
    expect(categoryTone({ name: "קפואים" })).toBe("frozen");
    expect(categoryTone({ name: "בקר וטלה" })).toBe("meat");
    expect(categoryTone({ name: "שמנים" })).toBe("oil");
    expect(categoryTone({ name: "חומרי ניקוי" })).toBe("cleaning");
  });
  it("falls back to the parent, then to other", () => {
    expect(categoryTone({ name: "ירקות עלים חדשים", parent: { name: "פירות וירקות" } })).toBe("produce");
    expect(categoryTone({ name: "משקאות" })).toBe("other");
    expect(categoryTone(null)).toBe("other");
  });
});
